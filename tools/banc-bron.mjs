// Aérodrome de Bron, haute altitude, voyages : serveur + Vite + vraie carte.
//   node tools/banc-bron.mjs [--palier=bas] [--out=/tmp/bronimg] [--vues=…] [--meteo=clair|gris|pluie] [--nuit] [--query=…] [--essais]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) || '1' : d; };
const URL = arg('url', 'http://127.0.0.1:5173'), OUT = arg('out', '/tmp/bronimg'), P = arg('palier', 'bas'), t0 = Date.now(); fs.mkdirSync(OUT, { recursive: true });
const dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const page = await b.newPage({ viewport: { width: 1000, height: 740 }, hasTouch: !!arg('tactile', '') });
page.on('pageerror', (e) => dit('ERREUR', e.message)); page.on('console', (m) => { if (/bron|couronne|région|error|THREE|voyage/i.test(m.text()) && !/GPU stall|resource/.test(m.text())) dit(m.text().slice(0, 1500)); });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); }, P);
const n = Number(arg('leger', 0)); if (n) await page.route('**/lyon-osm.json*', async (r) => { const d = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../client/public/lyon-osm.json'))); d.buildings = d.buildings.filter((q, i) => i % n === 0); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
await page.goto(`${URL}/?nocadre&debug&meteo=${arg('meteo', 'clair')}&noclips&${arg('query', '')}`); await page.fill('input[placeholder="Ton pseudo"]', `Bron${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 100000 });
await page.waitForFunction(() => window.__game?.ctx?.voyages, null, { timeout: 200000 }); await page.waitForTimeout(3000); dit('Lyon');
await page.evaluate(([nuit, por]) => { globalThis.__forcePhase = nuit ? 0.75 : 0.22; globalThis.__orBudget = 700; const g = window.__game; g.state.definitionFigee = true; if (por) { g.quality.preset.viewDistance = por; g.ctx.refairePortee?.(); } }, [!!arg('nuit', ''), Number(arg('portee', 2400))]);
const prendre = async (nom) => { const im = await page.evaluate(() => new Promise((ok) => { const p = window.__game.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; ok(window.__game.renderer.domElement.toDataURL('image/jpeg', 0.9)); }; })); fs.writeFileSync(`${OUT}/${nom}.jpg`, Buffer.from(im.split(',')[1], 'base64')); };
dit('voyage', await page.evaluate(async () => { const r = await window.__game.ctx.voyages.aller('bron'); const g = window.__game; return JSON.stringify({ r, bron: g.ctx.bron.stats(), p: g.controls.position }); }));
for (let i = 0; i < 200; i++) { const s = await page.evaluate(() => window.__game.ctx.couronne.stats()); if (s.etat === 'echec' || (s.etat === 'pret' && !s.file)) { dit(s.etat, s.batiments, s.erreur); break; } await page.waitForTimeout(1000); }
await page.waitForTimeout(2500);
if (arg('eval', '')) { dit(await page.evaluate(fs.readFileSync(arg('eval'), 'utf8'))); for (const [k, v] of Object.entries(await page.evaluate(() => window.__photos ?? {}))) fs.writeFileSync(`${OUT}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64')); }
if (arg('ecran', '')) await page.screenshot({ path: `${OUT}/ecran.png` });
// [x, y (< 5 : au-dessus du sol), z, cap (0 = nord), tangage]
const V = { arrivee: [8357, 0, 3409, -1.283, 0], avions: [8362, 0, 3428, -1.0, 0], hangar: [8385, 0, 3400, 1.86, 0.1], tour: [8335, 0, 3120, 2.46, 0.22], rafale: [8380, 0, 3440, -1.9, 0], herbe: [8440, 0, 3340, -1.9, -0.1], piste: [8590, 0, 2980, -2.85, 0], pisteair: [8440, 260, 2300, -2.85, -0.35], ensemble: [7700, 700, 2900, -1.7, -0.5], approche: [9080, 140, 4640, 0.29, -0.1], ancien: [2910, 0, 560, 1.4, 0], ancienair: [3300, 180, 900, 0.9, -0.35],
  h2000: [0, 1500, 1500, 0.3, -0.35], lyon15: [-16418, 15240, 14180, -0.86, -0.75], ville2700: [2064, 2679, 352, 1.1, -0.75], dessus2: [0, 3300, 0, 0.6, -0.35], h4000: [0, 4000, 0, -1.2, -0.25], h8000: [0, 8000, 0, -1.2, -0.3], h15000: [0, 15200, 0, -1.2, -0.3], h15000n: [0, 15200, 0, 0.2, -0.8], couche: [0, 2100, 0, -1.2, 0], dessus: [0, 2650, 0, -1.2, -0.12], dessous: [0, 1700, 0, -1.2, 0.1] };
for (const k of arg('vues', Object.keys(V).join(',')).split(',')) {
  const v = V[k]; if (!v) continue;
  const s = await page.evaluate(async ([x, y, z, cap, tan]) => {
    const g = window.__game, c = g.controls, img = () => new Promise((r) => requestAnimationFrame(r)); if (y < 5) { c.setFlying?.(false); g.state.flying = false; y = g.ctx.terrainHeight(x, z) + 0.1; } else { c.setFlying?.(true); g.state.flying = true; }
    for (let i = 0; i < 40; i++) { c.position.set(x, y, z); c.velocity?.set?.(0, 0, 0); c.setLook(cap, tan); await img(); await new Promise((r) => setTimeout(r, 60)); }
    const r = g.renderer, a = r.info.autoReset; r.info.autoReset = false; r.info.reset(); c.position.set(x, y, z); await img(); await img(); const o = { calls: r.info.render.calls / 2, tri: r.info.render.triangles / 2 }; r.info.autoReset = a; return { ...o, y: c.position.y, p: [c.position.x, c.position.z], reg: g.ctx.hauteCiel?.etat, k: g.ctx.auDessus };
  }, v);
  await prendre(k); dit(k, Math.round(s.calls), 'appels', (s.tri / 1e6).toFixed(2), 'M', 'y', s.y.toFixed(0), s.p.map(Math.round).join(','), s.reg, (s.k ?? 0).toFixed(2));
}
await b.close();
