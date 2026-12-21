#!/usr/bin/env node
// BANC DES OMBRES DE VILLE (render/ombresVille.js) : coût par image, mesuré À
// CHAUD en alternant avec / sans (ctx.cityShadows.setEnabled) au même endroit.
// En rendu logiciel (SwiftShader) le temps d'image suit le coût par pixel :
// c'est un majorant pour un vrai GPU, pas une mesure absolue.
//   npm run dev, puis : node tools/banc-ombres.mjs [--palier=bas] [--size=960x540] [--out=banc]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const URL = arg('url', 'http://localhost:5173'), PALIER = arg('palier', 'bas'), OUT = arg('out', 'banc');
const [W, H] = arg('size', '960x540').split('x').map(Number);
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* global */ }
  return import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
}
// la rue Saint-Jean passe en DERNIER : le premier tour du balayage (64 lignes par image, ~1 s sur un GPU,
// ~20 s en rendu logiciel) fausserait sa mesure
const LIEUX = { terreaux: [20, -1180, 1.7, 0], toits: [120, -380, 75, 0.6], stjean: [-383, -376, 1.7, -0.283] };

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.addInitScript((p) => {
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
}, PALIER);
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) errs.push(m.text().slice(0, 600)); });
await page.goto(`${URL}/?debug&meteo=clair`);
await page.fill('input[placeholder="Ton pseudo"]', `Ombres${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.cityShadows, null, { timeout: 600000 });
await page.evaluate(() => { window.__game.state.tournage = true; }); // ni résolution ni portée adaptatives
await page.waitForTimeout(8000);
fs.mkdirSync(OUT, { recursive: true });
const res = { palier: PALIER, taille: `${W}x${H}` };
res.cartes = await page.evaluate(() => { const s = window.__game.ctx.cityShadows; return { cases: s.size, m: +s.cell.toFixed(2), fenetre: s.reach, hauteurs: s.stats }; });
for (const [nom, [x, z, y, yaw]] of Object.entries(LIEUX)) {
  await page.evaluate(([x, y, z, yaw]) => { const g = window.__game; g.controls.teleport(x, y, z, yaw); g.controls.setLook?.(yaw, -0.1); }, [x, y, z, yaw]);
  await page.waitForTimeout(4000);
  // 6 tranches alternées de 24 images : médiane du temps d'image de chaque état
  const r = await page.evaluate(async () => {
    const s = window.__game.ctx.cityShadows, out = { avec: [], sans: [] };
    const run = (n) => new Promise((ok) => { const t = []; let last = performance.now(); const f = () => { const now = performance.now(); t.push(now - last); last = now; if (t.length >= n) ok(t); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    for (let k = 0; k < 6; k++) {
      const on = k % 2 === 0;
      s.setEnabled(on);
      await run(4);
      out[on ? 'avec' : 'sans'].push(...(await run(24)));
    }
    s.setEnabled(true);
    const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
    return { avec: +med(out.avec).toFixed(1), sans: +med(out.sans).toFixed(1) };
  });
  res[nom] = { ...r, surcout: `${(((r.avec - r.sans) / r.sans) * 100).toFixed(1)} %` };
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, `ombres-${nom}.jpg`), quality: 85, type: 'jpeg' });
}
console.log(JSON.stringify(res, null, 1));
if (errs.length) { console.error('Erreurs :', errs.slice(0, 4).join('\n')); process.exitCode = 1; }
await browser.close();
