// Contrôle fonctionnel : redimensionnement, changement de palier, AO coupée
import fs from 'node:fs';
import { launch, openGame, enterArena } from './common.mjs';
const auth = JSON.parse(fs.readFileSync('/home/claude/banc/auth.json', 'utf8'));
const { browser, context } = await launch();
const page = await openGame(context, auth);
const logs = [];
page.on('console', (m) => { if (/error|warn/i.test(m.type()) || /GL_|WebGL/i.test(m.text())) logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
await enterArena(page);
await page.evaluate(() => { const g = window.__game; g.ctx.updatables.push(() => { g.controls.teleport(20000 - 20, 0, 40, 0); g.controls.setLook(0, -0.02); }); });
await page.addStyleTag({ content: 'body > *:not(#app) { visibility: hidden !important; }' });
const shot = async (n) => {
  await page.waitForTimeout(6000);
  const info = await page.evaluate(() => {
    const g = window.__game, v = new (g.camera.position.constructor)();
    g.renderer.getDrawingBufferSize(v);
    return { buffer: [v.x, v.y], pr: g.renderer.getPixelRatio(), palier: g.quality.level, post: g.post.enabled };
  });
  await page.screenshot({ path: `/home/claude/banc/out/rs-${n}.png` });
  console.log(n, JSON.stringify(info));
};
await shot('1-1280x720');
await page.setViewportSize({ width: 900, height: 700 }); await shot('2-900x700');
await page.setViewportSize({ width: 1280, height: 720 }); await shot('3-retour');
await page.evaluate(() => window.__game.post.setAO(false)); await shot('4-sans-ao');
await page.evaluate(() => window.__game.post.setAO(true));
await page.evaluate(() => window.__game.quality.set('moyen')); await shot('5-moyen');
await page.evaluate(() => window.__game.quality.set('eleve')); await shot('6-eleve');
console.log('LOGS', logs.length ? logs.join('\n') : 'aucun avertissement');
await browser.close();
