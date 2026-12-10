// Galerie des modèles de voitures (page de banc servie par Vite)
import { launch } from './common.mjs';
const { browser, context } = await launch();
const page = await context.newPage();
page.on('console', (m) => console.log('[page]', m.text()));
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
const out = process.argv[2] ?? '/home/claude/banc/out-car/galerie';
for (const [view, extra] of [['trois-quarts', ''], ['profil', ''], ['nuit', '&lights=1&bg=%23141a26']]) {
  await page.goto(`http://localhost:5173/_banc_voitures.html?view=${view === 'nuit' ? 'trois-quarts' : view}${extra}`);
  await page.waitForFunction(() => window.__done, null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}-${view}.png` });
}
await browser.close();
