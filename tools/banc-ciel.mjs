// Une page du jeu (Lyon ou ?ville=chamonix), un script joué dedans, ses photos.
//   node tools/banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-alpes-cham.js [--palier=bas] [--meteo=clair] [--out=/tmp/ciel] [--url=http://127.0.0.1:3000] [--ecran]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) || '1' : d; };
const URL = arg('url', 'http://127.0.0.1:3000'), OUT = arg('out', '/tmp/ciel'), t0 = Date.now(); fs.mkdirSync(OUT, { recursive: true }); const dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const page = await b.newPage({ viewport: { width: 1000, height: 740 }, hasTouch: !!arg('tactile', '') });
page.on('pageerror', (e) => dit('ERREUR', e.message)); page.on('console', (m) => { if (/alpes|error|THREE|warn|riposte/i.test(m.text()) && !/GPU stall|resource|toNonIndexed/.test(m.text())) dit(m.text().slice(0, 1200)); });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); globalThis.__forcePhase = 0.22; }, arg('palier', 'bas'));
await page.goto(`${URL}/?nocadre&debug&meteo=${arg('meteo', 'clair')}&noclips&${arg('query', '')}`); await page.fill('input[placeholder="Ton pseudo"]', `Ciel${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 100000 });
await page.waitForFunction(() => window.__game?.ctx?.voyages, null, { timeout: 300000 }); await page.waitForTimeout(2500); dit('monde prêt');
dit(await page.evaluate(fs.readFileSync(arg('eval'), 'utf8'))); for (const [k, v] of Object.entries(await page.evaluate(() => window.__photos ?? {}))) fs.writeFileSync(`${OUT}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
if (arg('ecran', '')) await page.screenshot({ path: `${OUT}/ecran.jpg`, type: 'jpeg', quality: 88 });
await b.close();
