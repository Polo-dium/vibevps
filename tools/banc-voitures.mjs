// Banc des voitures : photographie client/banc-voitures.html (serveur Vite).
// node tools/banc-voitures.mjs --out=/tmp/v --palier=moyen --lod=1 --vues=0,1 --voitures=0,1,2
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const pw = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const { chromium } = pw;
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1];
const out = arg('out', '/tmp/voitures'), palier = arg('palier', 'moyen'), lod = arg('lod', '1');
const vues = arg('vues', '0,1,2').split(',').map(Number);
const size = arg('size', '960x540').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: size[0], height: size[1] } });
page.on('pageerror', (e) => console.log('ERREUR', e.message));
await page.goto(`${arg('url', 'http://localhost:5173')}/banc-voitures.html?palier=${palier}&lod=${lod}${process.argv.includes('--nuit') ? '&nuit' : ''}`);
await page.waitForFunction(() => window.pret, null, { timeout: 120000 });
const types = await page.evaluate(() => window.CAR_TYPES);
const cars = arg('voitures', types.map((_, i) => i).join(',')).split(',').map(Number);
for (const i of cars) for (const v of vues) {
  await page.evaluate(([v, i]) => window.vue(v, i), [v, i]);
  const f = `${out}/${types[i]}-v${v}-l${lod}${process.argv.includes('--nuit') ? '-nuit' : ''}.jpg`;
  await page.screenshot({ path: f, type: 'jpeg', quality: 88 });
  console.log('✔', f);
}
await b.close();
