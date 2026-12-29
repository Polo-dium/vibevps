// VUES D'UN SOL OU D'UN DÉCOR, VRAI RENDU, MATIÈRES DE PRÈS CHARGÉES (banc-photos fige l'horloge : elles n'y apparaissent pas).
//   node tools/banc-vues.mjs --vues=x,z,cap,tangage[,hauteur][;…] [--palier=eleve] [--rayon=600 : ville réduite, pour tenir en mémoire]
//     [--ville=chamonix] [--phase=0.22] [--meteo=clair] [--taille=960x540] [--query=…] [--eval=fichier.js] [--ms : temps d'image] [--out=/tmp/vues] [--url=…]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) || '1' : d; };
const t0 = Date.now(), dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a), out = arg('out', '/tmp/vues'), [w, h] = arg('taille', '960x540').split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=3400'] });
const page = await b.newPage({ viewport: { width: w, height: h } }); page.on('pageerror', (e) => dit('ERREUR', e.message)); page.on('crash', () => { dit('ONGLET TUÉ'); process.exit(1); }); page.on('console', (m) => { if (/THREE\.|GL_INVALID|ERROR|INVALID/.test(m.text()) && !/GPU stall|toNon/.test(m.text())) dit(m.text().slice(0, 1500)); });
await page.addInitScript(([p, ph]) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); globalThis.__forcePhase = +ph; }, [arg('palier', 'eleve'), arg('phase', '0.22')]);
const rayon = +arg('rayon', 0); if (rayon) await page.route(/lyon-osm\.json/, async (route) => { const f = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/public/lyon-osm.json'), d = JSON.parse(fs.readFileSync(f)), R = rayon * (d.scale ?? 1); const pt = (o) => (Array.isArray(o) ? o : o.p); d.buildings = d.buildings.filter((o) => Math.hypot(pt(o)[0], pt(o)[1]) < R); await route.fulfill({ json: d }); });
const ville = arg('ville', ''); await page.goto(`${arg('url', 'http://127.0.0.1:5173')}/?nocadre&debug&noclips&meteo=${arg('meteo', 'clair')}${ville ? `&ville=${ville}` : ''}&${arg('query', '')}`);
await page.fill('input[placeholder="Ton pseudo"]', `Vues${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 200000 });
await page.waitForFunction((v) => (v ? window.__game?.ctx?.montagne : window.__game?.ctx?.carres), ville, { timeout: 500000 }); dit('monde prêt'); await page.waitForTimeout(6000);
if (arg('eval', '')) dit('eval', JSON.stringify(await page.evaluate(fs.readFileSync(arg('eval', ''), 'utf8')))?.slice(0, 3000));
let i = 0; for (const vue of arg('vues', '0,0,0,-0.2').split(';')) {
  const r = await page.evaluate(async ([[X, Z, cap, tang = 0, haut = 0], mesure]) => {
    const g = window.__game, c = g.controls, R = g.renderer, H = g.ctx.terrainHeight, att = (ms) => new Promise((q) => setTimeout(q, ms));
    document.querySelectorAll('.arrivee, #arrivee').forEach((e) => e.remove()); c.teleport(X, H(X, Z) + 0.15 + haut, Z, cap); c.setLook?.(cap, tang); await att(7000);
    return new Promise((ok) => { const post = g.post, pr = post.render; post.render = (...a) => { c.position.set(X, H(X, Z) + haut, Z); c.setLook?.(cap, tang); post.render = (...a2) => { post.render = pr; R.info.autoReset = false; R.info.reset(); pr.apply(post, a2); const url = R.domElement.toDataURL('image/png'), n = R.info.render.calls, t = R.info.render.triangles; R.info.autoReset = true; let ms = null; if (mesure) { const gl = R.getContext(), px = new Uint8Array(4), T = []; for (let k = 0; k < 7; k++) { const d = performance.now(); pr.apply(post, a2); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - d); } ms = Math.round(T.sort((p, q) => p - q)[3]); } ok({ url, n, t, ms, cap: c.yaw }); }; pr.apply(post, a); }; });
  }, [vue.split(',').map(Number), !!arg('ms', '')]);
  fs.writeFileSync(`${out}/${arg('nom', 'vue')}${i}.png`, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; dit(`${arg('nom', 'vue')}${i++}`, JSON.stringify(r));
}
await b.close(); process.exit(0);
