// MÉMOIRE EN JEU (27/12/2026) : objets JS, tableaux (sommets gardés par three), tampons et textures du GPU, une fois
// la ville posée puis après un tour de carte. node tools/banc-memoire.mjs [--palier=eleve] [--query=sanscarres] [--out=/tmp/mem] [--url=…]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const URL = arg('url', 'http://127.0.0.1:5173'), OUT = arg('out', '/tmp/mem'), t0 = Date.now(); fs.mkdirSync(OUT, { recursive: true });
const dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--max-old-space-size=2048'] });
const page = await b.newPage({ viewport: { width: 360, height: 240 } });
page.on('crash', () => { dit('PAGE TUÉE'); process.exit(1); }); page.on('pageerror', (e) => dit('ERREUR', e.message)); page.on('console', (m) => { if (/carrés|Préchauffe|error|Error/.test(m.text()) && !/resource|ERR_/.test(m.text())) dit(m.text().slice(0, 300)); });
await page.addInitScript((p) => {
  addEventListener('webglcontextlost', () => console.warn('[carrés] CONTEXTE PERDU'), true);
  for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); globalThis.__forcePhase = 0.22;
  const G = window.__gpu = { buf: 0, tex: 0, monte: 0 }, P = WebGL2RenderingContext.prototype, sz = new WeakMap(), bd = new WeakMap(), ts = new WeakMap(), tb = new WeakMap();
  const bb = P.bindBuffer, da = P.bufferData, db = P.deleteBuffer, bt = P.bindTexture, st = P.texStorage2D, dt = P.deleteTexture;
  const de = (m, o) => m.get(o) ?? m.set(o, {}).get(o);
  P.bindBuffer = function (t, x) { de(bd, this)[t] = x; return bb.call(this, t, x); };
  P.bufferData = function (t, d, ...r) { const x = bd.get(this)?.[t], n = typeof d === 'number' ? d : d?.byteLength ?? 0; if (x) { G.buf += n - (sz.get(x) ?? 0); sz.set(x, n); G.monte += n; } return da.call(this, t, d, ...r); };
  P.deleteBuffer = function (x) { if (x && sz.has(x)) { G.buf -= sz.get(x); sz.delete(x); } return db.call(this, x); };
  P.bindTexture = function (t, x) { de(tb, this)[t] = x; return bt.call(this, t, x); };
  P.texStorage2D = function (t, l, f, w, h) { const x = tb.get(this)?.[t]; if (x) { const n = w * h * 4 * (l > 1 ? 1.33 : 1) * (t === this.TEXTURE_CUBE_MAP ? 6 : 1); G.tex += n - (ts.get(x) ?? 0); ts.set(x, n); } return st.apply(this, arguments); };
  P.deleteTexture = function (x) { if (x && ts.has(x)) { G.tex -= ts.get(x); ts.delete(x); } return dt.call(this, x); };
}, arg('palier', 'eleve'));
await page.goto(`${URL}/?nocadre&debug&meteo=clair&noclips&${arg('query', '')}`); await page.fill('input[placeholder="Ton pseudo"]', `Mem${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 200000 });
await page.waitForFunction(() => window.__game?.ctx?.voyages, null, { timeout: 300000 }); dit('monde prêt');
const cdp = await page.context().newCDPSession(page); await cdp.send('HeapProfiler.enable');
const releve = async (nom) => {
  await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'), p = await page.evaluate(() => ({ g: window.__gpu, m: performance.memory.usedJSHeapSize, c: window.__game.ctx.carres?.stats?.() ?? null, vue: Math.round(window.__game.ctx.viewDistance) })), M = (n) => Math.round(n / 1e6);
  dit(`${nom} : objets JS ${M(h.usedSize)} Mo, tableaux ${M(h.backingStorageSize ?? 0)} Mo (le jeu affiche ${M(p.m)}) | GPU tampons ${M(p.g.buf)} Mo, textures ${M(p.g.tex)} Mo, envoyé ${M(p.g.monte)} Mo | vue ${p.vue} | ${JSON.stringify(p.c)}`);
};
for (let i = 0; i < +arg('attente', 150); i++) { if (i % 12 === 0) await cdp.send('HeapProfiler.collectGarbage'); if (await page.evaluate(() => !!window.__game.prechauffe?.fini)) break; await page.waitForTimeout(1000); if (i % 60 === 59) dit(JSON.stringify(await page.evaluate(() => ({ tampons: Math.round(window.__gpu.buf / 1e6), carres: window.__game.ctx.carres?.stats?.(), avance: window.__game.prechauffe?.avancement })))); }
await page.waitForTimeout(6000); await releve('Bellecour');
const LIEUX = { terreaux: [-60, -1190, 0.3], partdieu: [1900, -400, -1.2], croixrousse: [-300, -2300, 2.6], gerland: [700, 2600, 0.4], retour: [0, 60, 0] };
if (arg('tour', '1') !== '0') for (const [k, [x, z, cap]] of Object.entries(LIEUX)) {
  const ms = await page.evaluate(async ([x, z, cap]) => { const g = window.__game, c = g.controls, t = performance.now(), H = g.ctx.terrainHeight(x, z); c.teleport(x, H + 0.2, z); c.setLook(cap, 0.05); let n = 0; for (; n < 100; n++) { await new Promise((r) => setTimeout(r, 200)); if (!g.ctx.carres?.attente?.()) break; } return Math.round(performance.now() - t); }, [x, z, cap]);
  await page.waitForTimeout(4000); await releve(`${k} (carrés réveillés en ${ms} ms)`);
  fs.writeFileSync(`${OUT}/${k}.jpg`, Buffer.from((await page.evaluate(() => new Promise((ok) => { const p = window.__game.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; ok(window.__game.renderer.domElement.toDataURL('image/jpeg', 0.88)); }; }))).split(',')[1], 'base64'));
}
await b.close();
