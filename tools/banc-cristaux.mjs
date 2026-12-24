// Photos des modèles des cristaux (client/banc-cristaux.html), sans la montagne :
//   node tools/banc-cristaux.mjs --url=http://localhost:5243 --out=/tmp/x 'vue=four&mineral=1' 'vue=pieces' …
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
import fs from 'node:fs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = arg('out', '/tmp/cristaux-photos'), url = arg('url', 'http://localhost:5243'), [w, h] = arg('size', '1100x650').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('pageerror', (e) => console.log('ERREUR', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300)); });
let i = 0;
for (const v of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  await p.goto(`${url}/banc-cristaux.html?${v}`, { waitUntil: 'commit', timeout: 60000 });
  await p.waitForFunction(() => window.pret, null, { timeout: 60000 }).catch(() => console.log('pas prêt :', v));
  const f = `${out}/${arg('nom', 'c')}${i++}.png`;
  await p.screenshot({ path: f }); console.log(f, v, JSON.stringify(await p.evaluate(() => window.pret)));
}
await b.close();
