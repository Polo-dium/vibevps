// Une SOURIS sur un appareil tactile (Samsung DeX, PC à écran tactile) : ☰ répond au clic, le clic dans la vue prend la souris, elle
// fait tourner le regard, avec et sans capture par le navigateur ; un doigt posé rend les boutons.
//   node tools/banc-souris.mjs [--url=http://127.0.0.1:5173] [--sanscapture] [--out=/tmp/souris]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) || '1' : d; }, OUT = arg('out', '/tmp/souris'), dit = console.log; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 1100, height: 620 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36' }), p = await c.newPage(); p.on('pageerror', (e) => dit('ERREUR', e.message));
await p.route(/lyon-osm\.json/, (r) => r.abort()); // (petite ville : seul le maniement compte)
await p.addInitScript((sans) => { for (const [k, v] of Object.entries({ lyon_quality: 'bas', lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); if (sans) { Element.prototype.requestPointerLock = undefined; } }, !!arg('sanscapture', ''));
await p.goto(`${arg('url', 'http://127.0.0.1:5173')}/?nocadre&debug&meteo=clair&noclips&souris`); await p.fill('input[placeholder="Ton pseudo"]', `Souris${Date.now() % 1e5}`); await p.tap('#name-go', { noWaitAfter: true });
await p.waitForFunction(() => window.__game?.ctx?.voyages, null, { timeout: 200000 }); await p.waitForTimeout(3000);
const etat = () => p.evaluate(() => { const g = window.__game, vu = (s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }; return { souris: document.body.classList.contains('souris'), prise: g.state.pointerLocked, libre: document.body.classList.contains('souris-libre'), menu: !document.querySelector('#touch-menu').classList.contains('hidden'), saut: vu('#tb-jump'), hamburger: vu('#tb-menu'), lacet: +g.controls.yaw.toFixed(2), arme: g.state.weaponEquipped, balles: g.weapon.ammo ?? document.querySelector('#hud-ammo')?.textContent }; });
dit('au doigt', JSON.stringify(await etat())); await p.mouse.move(500, 300); await p.mouse.move(520, 310); dit('la souris bouge', JSON.stringify(await etat()));
await p.click('#tb-menu'); await p.waitForTimeout(400); dit('clic sur ☰', JSON.stringify(await etat())); await p.screenshot({ path: `${OUT}/menu.png` });
await p.click('#tb-menu-close'); await p.waitForTimeout(400); dit('clic sur ×', JSON.stringify(await etat()));
await p.mouse.click(550, 200); await p.waitForTimeout(1100); dit('clic dans la vue', JSON.stringify(await etat()));
for (let i = 0; i < 10; i++) await p.mouse.move(550 + i * 20, 200); await p.waitForTimeout(300); dit('souris à droite', JSON.stringify(await etat()));
if (arg('sanscapture', '')) { await p.mouse.move(1097, 300); await p.waitForTimeout(900); dit('tenue au bord droit', JSON.stringify(await etat())); await p.mouse.move(550, 300); }
await p.evaluate(() => { const g = window.__game; g.weapon.toggle(true); }); await p.waitForTimeout(1500); dit('arme sortie', JSON.stringify(await etat())); await p.mouse.down(); await p.waitForTimeout(1200); await p.mouse.up(); dit('tir au clic', JSON.stringify(await etat())); await p.screenshot({ path: `${OUT}/vue.png` });
await p.keyboard.press('Escape'); await p.evaluate(() => document.exitPointerLock()); await p.waitForTimeout(300); dit('Échap', JSON.stringify(await etat()));
await p.touchscreen.tap(400, 300); await p.waitForTimeout(400); dit('un doigt', JSON.stringify(await etat())); await b.close();
