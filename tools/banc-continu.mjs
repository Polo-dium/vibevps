// Banc de la CARTE CONTINUE Lyon – Monts d'Or (world/orDansLyon.js) : vole plein nord dans le vrai jeu, relève les
// blocages du fil principal pendant que l'autre monde se bâtit, photographie, puis visite le fort.
//   node tools/banc-continu.mjs [--palier=bas] [--out=/tmp/continu] [--query=…] [--eval=fichier.js]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { compteurGpu } from './compteur-gpu.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const OUT = arg('out', '/tmp/continu'), URL = arg('url', 'http://127.0.0.1:5173');
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 860, height: 484 } }); let erreurs = 0;
page.on('pageerror', (e) => { erreurs++; console.log('ERREUR', e.message, (e.stack ?? '').split('\n')[1]); });
page.on('console', (m) => { if (/monts d’or|Monts d’Or|fort\]|Couzon\]|THREE.WebGL|carte continue/.test(m.text())) console.log('  ·', m.text().slice(0, 400)); });
await page.addInitScript(compteurGpu);
await page.addInitScript((p) => {
  for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_arcade_tutorial_v1: '3' })) localStorage.setItem(k, v);
  window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
}, arg('palier', 'bas'));
const t0 = Date.now(), dit = (...m) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`, ...m);
// --leger=N : un immeuble de Lyon sur N (deux villes au palier Moyen ne tiennent pas dans 8 Go avec un rendu logiciel)
if (arg('leger', '')) await page.route('**/lyon-osm.json*', async (r) => { const d = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../client/public/lyon-osm.json'))); const n = Number(arg('leger')); d.buildings = d.buildings.filter((b, i) => i % n === 0); await r.fulfill({ json: d }); });
const rss = () => `${Math.round(execSync("ps -eo rss,args | grep '[c]hrome-headless' | awk '{s+=$1} END {print s/1024}'").toString())} Mo en tout`;
await page.goto(`${URL}/?nocadre&debug&meteo=clair&${arg('query', '')}`);
await page.fill('input[placeholder="Ton pseudo"]', `Cont${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.parLesAirs, null, { timeout: 400000 }); await page.waitForTimeout(9000);
await page.evaluate(() => { const c = [...document.querySelectorAll('button')].filter((b) => /^[×✕]$/.test(b.textContent.trim()) && b.offsetParent); c.forEach((b) => b.click()); const s = document.createElement('style'); s.textContent = '#hud, .toast, #toasts, #help { opacity: .0 !important }'; document.head.append(s); });
await page.evaluate(() => { const g = window.__game; g.ctx.updatables.push(() => { g.ctx.hideSelfBody = true; globalThis.__forcePhase = 0.2; }); });
const photo = (n) => page.screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 86, timeout: 120000 });
const etat = () => page.evaluate(() => { const g = window.__game, C = g.ctx.carteContinue, p = g.controls.position, r = g.renderer.info; return JSON.stringify({ p: [p.x, p.y, p.z].map(Math.round), sol: Math.round(g.ctx.terrainHeight(p.x, p.z)), ...C?.stats(), tri: r.render.triangles, geo: r.memory.geometries, tas: Math.round(performance.memory.usedJSHeapSize / 1e6) }); });
const blocages = (depuis) => page.evaluate((d) => { const L = window.__lt.filter((x) => x[0] >= d); return `${L.length} blocages > 50 ms, pire ${Math.max(0, ...L.map((x) => x[1]))} ms, total ${L.reduce((a, x) => a + x[1], 0)} ms ; les pires : ${L.sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[1]).join(' ')}`; }, depuis);
const maintenant = () => page.evaluate(() => performance.now());
globalThis.G = { page, photo, etat, blocages, maintenant, dit };
const cdp = await page.context().newCDPSession(page), tas = async () => { await cdp.send('HeapProfiler.collectGarbage'); const u = await cdp.send('Runtime.getHeapUsage'), g = await page.evaluate(() => window.__gpu); return `mémoire : tas ${Math.round(u.usedSize / 1e6)} Mo, tableaux ${Math.round((u.backingStorageSize ?? 0) / 1e6)} Mo, carte graphique ${Math.round(g.buf / 1e6)} Mo de tampons + ${Math.round(g.tex / 1e6)} Mo de textures`; };
dit('Lyon', await etat(), await tas(), rss());
// repère : quinze secondes de vol SANS rien charger
await page.evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.controls.teleport(-1030, 260, 900, 0); g.ctx.setLook(0, -0.1); g.controls.setFlying(true); g.state.flying = true; g.controls.setHover(true); });
await page.waitForTimeout(4000); let d = await maintenant(); await page.waitForTimeout(15000); dit('vol au-dessus de Lyon, rien à charger :', await blocages(d));
d = await maintenant(); await page.evaluate(() => { window.__g0 = window.__gpu.gros?.length ?? 0; });
await page.evaluate(() => { const g = window.__game; g.controls.teleport(-1030, 260, -1500, 0); });
// journal des images lentes : durée, programmes compilés, géométries envoyées
await page.evaluate((b) => { if (b) globalThis.__orBudget = b; const r = window.__game.renderer, L = window.__img = []; let t = performance.now(), p = r.info.programs.length, g = r.info.memory.geometries; const f = () => { const n = performance.now(), q = r.info.programs.length, h = r.info.memory.geometries; L.push([Math.round(n - t), q - p, h - g, window.__game.ctx.carteContinue.etat]); t = n; p = q; g = h; requestAnimationFrame(f); }; f(); }, Number(arg('budget', 0)));
let sol = 0; for (let k = 0; k < 400; k++) { await page.waitForTimeout(500); const e = JSON.parse(await etat()); if (e.erreur) { dit('ÉCHEC', e.erreur); erreurs++; break; } if (!sol && e.etat !== 'charge' && e.etat !== 'repos') { sol = 1; dit('le sol est là', JSON.stringify(e)); await photo('1-sol'); } if (k % 20 === 0) dit(e.etat, 'file', e.file, 'pièces', e.enfants); if (e.etat === 'pret' && !e.file) break; }
dit('chargé', await etat()); dit('pendant le chargement :', await blocages(d)); dit('images les plus lentes [ms, programmes, géométries, état] :', await page.evaluate(() => JSON.stringify([...window.__img].sort((a, b) => b[0] - a[0]).slice(0, 12)))); dit(await tas(), rss()); dit('tranches :', await page.evaluate(() => JSON.stringify(window.__game.ctx.carteContinue.mesures())));
const vue = async (n, x, y, z, yaw, pitch = -0.15, ms = 7000) => { await page.evaluate(([x, y, z, yaw, pitch]) => { const g = window.__game; g.controls.teleport(x, y, z, yaw); g.ctx.setLook(yaw, pitch); }, [x, y, z, yaw, pitch]); await page.waitForTimeout(ms); await photo(n); dit(n, await etat()); };
if (!process.argv.includes('--sans-vues')) {
  await vue('2-couture', -1030, 230, -3000, 0); await vue('3-couture-retour', -1400, 330, -5200, Math.PI, -0.2); await vue('4-monts-dor', -1500, 420, -5600, 0.25); await vue('5-de-cote', 2600, 300, -4200, 1.1, -0.1);
  await vue('6-fort', -2990, 372, -9230, -Math.PI / 2, 0); await vue('7-limonest', -4400, 330, -8700, 0.6);
}
const ev = arg('eval', ''); if (ev) await (await import(path.resolve(ev))).default(globalThis.G);
dit(erreurs ? `${erreurs} ERREUR(S)` : 'OK'); await browser.close(); process.exit(erreurs ? 1 : 0);
