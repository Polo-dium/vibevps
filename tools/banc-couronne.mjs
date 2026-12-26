// La couronne de Lyon (world/couronne.js) vue d'avion et du bord de la carte. Serveur + Vite + vraie carte.
//   node tools/banc-couronne.mjs [--palier=bas] [--out=/tmp/couronne] [--vues=ne,no…] [--nuit] [--or] [--leger=6]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
import { compteurGpu } from './compteur-gpu.mjs';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.split('=')[1] ?? '1' : d; };
const URL = arg('url', 'http://127.0.0.1:5173'), OUT = arg('out', '/tmp/couronne'), P = arg('palier', 'bas'), t0 = Date.now(); fs.mkdirSync(OUT, { recursive: true });
const dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const page = await b.newPage({ viewport: { width: 960, height: 600 } });
page.on('pageerror', (e) => dit('ERREUR', e.message)); page.on('console', (m) => { if (/couronne|monts d|error|THREE/i.test(m.text()) && !/GPU stall|resource/.test(m.text())) dit(m.text().slice(0, 700)); });
await page.addInitScript(compteurGpu);
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); }, P);
if (arg('leger', '')) await page.route('**/lyon-osm.json*', async (r) => { const d = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../client/public/lyon-osm.json'))), n = Number(arg('leger')); d.buildings = d.buildings.filter((x, i) => i % n === 0); await r.fulfill({ json: d }); });
await page.goto(`${URL}/?nocadre&debug&meteo=clair&noclips`); await page.fill('input[placeholder="Ton pseudo"]', `Cou${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.couronne, null, { timeout: 400000 }); await page.waitForTimeout(3000); dit('Lyon');
const gpu = () => page.evaluate(() => `${Math.round(window.__gpu.buf / 1e6)} Mo de tampons, ${Math.round(window.__gpu.tex / 1e6)} Mo de textures`); dit(await gpu());
await page.evaluate((n) => { globalThis.__forcePhase = n ? 0.75 : 0.22; window.__game.state.tournage = window.__game.state.tournage; window.__game.state.definitionFigee = true; }, !!arg('nuit', ''));
await page.evaluate((B) => { if (B) globalThis.__orBudget = 700; const g = window.__game; g.controls.setFlying?.(true); g.ctx.couronne.charger(); }, !arg('vrai', ''));
for (let i = 0; i < 300; i++) { const s = await page.evaluate(() => window.__game.ctx.couronne.stats()); if (s.etat === 'echec' || (s.etat === 'pret' && !s.file)) { dit(JSON.stringify(s)); break; } await page.waitForTimeout(700); }
if (arg('or', '')) { await page.evaluate(() => window.__game.ctx.carteContinue.charger()); for (let i = 0; i < 400; i++) { const s = await page.evaluate(() => window.__game.ctx.carteContinue.stats()); if (s.etat === 'pret' && !s.file) break; await page.waitForTimeout(700); } dit('monts d’or', await page.evaluate(() => JSON.stringify(window.__game.ctx.carteContinue.stats()))); }
dit(await gpu());
if (arg('eval', '')) dit(await page.evaluate(fs.readFileSync(arg('eval'), 'utf8')));
// [x, y, z, cap (0 = nord), tangage]
const V = { ne: [2700, 420, -2300, -0.7, -0.25], rhonenord: [1500, 260, -2900, -0.75, -0.2], saone: [-700, 300, -2700, 0.35, -0.2], est: [2900, 300, 300, -1.57, -0.2], sud: [-900, 380, 2700, 3.3, -0.22], ouest: [-2900, 420, 300, 1.57, -0.2], haut: [0, 2600, 2500, 0, -0.75], bordest: [3300, 6, 300, -1.57, 0], bas: [4300, 90, -400, -1.2, -0.15], lisiere: [3440, 60, -900, 0.3, -0.25], fourviere: [-1000, 190, -500, -1.3, -0.12], couloir: [-1500, 420, -3000, 0.1, -0.15], versor: [-2200, 500, -5200, 3.3, -0.2], saonenord: [400, 380, -5200, 0.1, -0.2] };
for (const n of arg('vues', Object.keys(V).filter((k) => arg('or', '') || !['versor'].includes(k)).join(',')).split(',')) {
  const v = V[n]; if (!v) continue;
  const s = await page.evaluate(async ([x, y, z, cap, tan]) => { const g = window.__game, c = g.controls; g.state.flying = true; const sol = g.ctx.terrainHeight(x, z); for (let i = 0; i < 26; i++) { c.position.set(x, (y < 100 ? Math.max(sol, 0) + y : y), z); c.velocity?.set?.(0, 0, 0); c.setLook(cap, tan); await new Promise((r) => setTimeout(r, 160)); } return { rendu: { ...g.renderer.info.render }, sol }; }, v);
  const im = await page.evaluate(() => new Promise((ok) => { const p = window.__game.post, r = p.render; p.render = (...a) => { const E = window.__game.camera ?? window.__game.ctx.camera, V = E ? E.children.map((c) => [c, c.visible]) : []; V.forEach(([c]) => { c.visible = false; }); const v = r.apply(p, a); V.forEach(([c, k]) => { c.visible = k; }); p.render = r; ok(window.__game.renderer.domElement.toDataURL('image/jpeg', 0.9)); return v; }; }));
  fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(im.split(',')[1], 'base64')); dit(n, s.rendu.calls, 'appels', (s.rendu.triangles / 1e6).toFixed(2), 'M', 'sol', s.sol.toFixed(1));
}
dit(await page.evaluate(() => JSON.stringify(window.__game.ctx.couronne.stats()))); await b.close();
