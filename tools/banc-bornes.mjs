// Banc des mini-jeux au doigt : vrai lanceur (shell.js), manette tactile, une
// partie jouée jusqu'au bout sur chaque borne, score envoyé, puis « rejouer » au
// bouton A. node tools/banc-bornes.mjs → /tmp/bornes/*.png (Vite sur 5173)
import { execSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const nav = await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined });
const p = await (await nav.newContext({ viewport: { width: 1000, height: 750 }, hasTouch: true, isMobile: true })).newPage();
p.on('pageerror', (e) => console.log('ERREUR', e.message));
fs.mkdirSync('/tmp/bornes', { recursive: true });
await p.route('**/api/scores', (r) => { scores.push(r.request().postDataJSON()); r.fulfill({ json: { leaderboard: [] } }); });
const scores = [];
await p.goto('http://localhost:5173/labo.html');
await p.evaluate(async () => {
  document.body.innerHTML = ''; await import('/src/ui/styles.css');
  const { createGameShell } = await import('/src/games/shell.js');
  window.shell = createGameShell({ onToast() {} });
});
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const doigt = (sel, type) => p.evaluate(([sel, type]) => { const e = document.querySelector(sel), t = new Touch({ identifier: 1, target: e, clientX: 0, clientY: 0 }); e.dispatchEvent(new TouchEvent(type, { changedTouches: [t], cancelable: true, bubbles: true })); }, [sel, type]);
const appui = async (sel, ms = 40) => { await doigt(sel, 'touchstart'); await attendre(ms); await doigt(sel, 'touchend'); };
const stick = (dx, dy, tenu) => p.evaluate(async ([dx, dy, tenu]) => {
  const e = document.querySelector('#pad-joy-base'), r = e.getBoundingClientRect(), ev = (type, x, y) => e.dispatchEvent(new TouchEvent(type, { changedTouches: [new Touch({ identifier: 2, target: e, clientX: r.left + r.width / 2 + x, clientY: r.top + r.height / 2 + y })], cancelable: true, bubbles: true }));
  ev('touchstart', 0, 0); ev('touchmove', dx * 50, dy * 50); await new Promise((f) => setTimeout(f, tenu)); ev('touchend', 0, 0);
}, [dx, dy, tenu]);
for (const id of ['tetris', 'snake', 'pacman', 'breakout']) {
  await p.evaluate((id) => window.shell.open({ id, title: id.toUpperCase() }), id);
  await attendre(700);
  const cadre = p.frames().find((f) => f !== p.mainFrame());
  await cadre.evaluate(() => { window.n = 0; addEventListener('keydown', () => window.n++); });
  await appui('.pad-a'); await attendre(200);
  const un = await cadre.evaluate(() => window.n);
  const vue = (nom) => p.locator('#game-frame-wrap').screenshot({ path: `/tmp/bornes/${nom}.png` });
  if (id === 'tetris') { await vue('tetris-0'); await appui('.pad-a'); await attendre(60); await vue('tetris-1'); await cadre.evaluate(() => { window.n = 0; }); await stick(-1, 0, 520); console.log('gauche tenue 0,5 s :', await cadre.evaluate(() => window.n), 'cases'); }
  scores.length = 0;
  const t0 = Date.now(); let k = 0;
  while (!scores.length && Date.now() - t0 < 90000) {
    k++;
    if (id === 'tetris') { await stick(k % 2 ? 1 : -1, 0, 60 + (k % 4) * 130); await appui('.pad-b'); }
    else if (id === 'snake') { await attendre(1500); }
    else if (id === 'pacman') { const [x, y] = [[1, 0], [0, 1], [-1, 0], [0, -1]][Math.floor(Math.random() * 4)]; await stick(x, y, 260); }
    else { await appui('.pad-a'); await attendre(500); }
    if (k === 6) await vue(id);
  }
  const score = scores[0]?.score;
  await vue(`${id}-fin`);
  await attendre(1100); await appui('.pad-a'); await attendre(400);
  await vue(`${id}-rejoue`);
  const avant = scores.length; await attendre(100);
  console.log(id, '· évènements par appui :', un, '· score :', score, '· envois :', avant);
  await p.evaluate(() => window.shell.close());
}
await nav.close();
