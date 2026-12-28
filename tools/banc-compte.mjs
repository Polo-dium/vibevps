// Deux appareils, un compte : la progression du premier arrive sur le second (vrai jeu construit, serveur local).
//   node tools/banc-compte.mjs [--url=http://127.0.0.1:3000] [--out=/tmp/compte]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => process.argv.find((v) => v.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, URL = arg('url', 'http://127.0.0.1:3000'), OUT = arg('out', '/tmp/compte'); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), nom = `Cpt${Date.now() % 1e6}`, t0 = Date.now(), dit = (...a) => console.log(Math.round((Date.now() - t0) / 1000), ...a);
async function appareil(n) {
  const c = await b.newContext({ viewport: { width: 1000, height: 740 } }), p = await c.newPage(); p.on('pageerror', (e) => dit(n, 'ERREUR', e.message));
  await p.addInitScript(() => { for (const [k, v] of Object.entries({ lyon_quality: 'bas', lyon_quality_manual: '1', lyon_lang: 'fr' })) localStorage.setItem(k, v); });
  await p.goto(`${URL}/?nocadre&debug&noclips&ville=chamonix`); await p.waitForSelector('#name-input:visible'); return p;
}
const jeu = (p) => p.waitForFunction(() => window.__game?.ctx?.tenues, null, { timeout: 200000 }), entrer = async (p, code) => { await p.fill('#name-input', nom); await p.fill('#pin-input', code); await p.click('#name-go'); };
const A = await appareil('A'); await A.screenshot({ path: `${OUT}/accueil.png` }); await entrer(A, 'traboule'); await jeu(A); dit('A joue');
await A.evaluate(() => { const T = window.__game.ctx.tenues; T.gagner('poilu'); T.porter('poilu'); localStorage.setItem('lyon_drift_best', '4321'); window.dispatchEvent(new Event('lyon:compte')); });
await A.waitForTimeout(1500); await A.screenshot({ path: `${OUT}/compte.png` }); await A.waitForTimeout(23000); await A.context().close(); dit('A fermé');
const B = await appareil('B'); await entrer(B, 'faux'); await B.waitForFunction(() => document.querySelector('#name-err').textContent); dit('B mauvais code :', await B.textContent('#name-err'));
await B.fill('#pin-input', 'traboule'); await B.click('#name-go'); await B.waitForTimeout(3000); await jeu(B);
dit('B', await B.evaluate(() => JSON.stringify({ tenue: window.__game.ctx.tenues.tenue.id, gagnees: [...window.__game.ctx.tenues.gagnees], drift: localStorage.getItem('lyon_drift_best'), accueil: Boolean(document.querySelector('.home-panel')) })));
await b.close();
