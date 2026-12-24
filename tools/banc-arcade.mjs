// Salle d'arcade dans le vrai jeu : bornes à jouer, bornes de départ (chacune est
// lancée et contrôlée), panneaux idées / bugs, armes à la main.
// node tools/banc-arcade.mjs [--palier=bas] [--tactile] → /tmp/arcade/*.jpg (npm run dev, vraie carte)
import { execSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d, tactile = process.argv.includes('--tactile');
const nav = await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await nav.newContext({ viewport: { width: 1000, height: 750 }, hasTouch: tactile, isMobile: tactile })).newPage();
p.setDefaultTimeout(300000);
let erreurs = 0, rate = 0;
p.on('pageerror', (e) => { erreurs++; console.log('ERREUR', e.message); });
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::|favicon/.test(m.text())) console.log('console', m.text().slice(0, 200)); });
fs.mkdirSync('/tmp/arcade', { recursive: true });
await p.addInitScript((q) => { localStorage.setItem('lyon_quality', q); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_tuto_done', '1'); localStorage.setItem('lyon_lang', 'fr'); globalThis.__forcePhase = 0.35; }, opt('palier', 'bas'));
await p.goto(`${opt('url', 'http://localhost:5173')}/?debug&nocadre&meteo=clair&${opt('query', '').replace(/,/g, '&')}`);
const c = p.locator('input[placeholder="Ton pseudo"]'); await c.waitFor(); const nom = 'Borne' + Date.now() % 10000; await c.fill(nom); await p.locator('#name-go').click();
await p.waitForFunction(() => window.__game?.cocoVille && window.__game.ctx.vtt);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
await attendre(4000);
const ok = (nom, v) => { if (!v) rate++; console.log(v ? '✓' : '✗', nom); };
const photo = (n) => p.screenshot({ path: `/tmp/arcade/${n}.jpg`, type: 'jpeg', quality: 85 });
// placer dans le repère de la salle : (x, z) local, regard vers (tx, tz) local
const placer = (x, z, tx, tz, pitch = 0) => p.evaluate(([x, z, tx, tz, pitch]) => {
  const g = window.__game, r = g.ctx.arcadeRepere, [a, b] = r.monde(x, z), [u, v] = r.monde(tx, tz), ry = Math.atan2(-(u - a), -(v - b));
  g.controls.teleport(a, (g.ctx.terrainHeight(a, b) ?? 0) + 0.1, b, ry); g.controls.setLook(ry, pitch);
}, [x, z, tx, tz, pitch]);
const ouvrir = (re) => p.evaluate((re) => { const it = window.__game.ctx.interactables.find((i) => new RegExp(re).test(i.label)); it?.action(); return !!it; }, re);
const etat = (f, a) => p.evaluate(f, a);
const choix = async (n) => { await p.locator('.pedalo-choix button').nth(n - 1).click(); await attendre(500); };
if (!process.argv.includes('--armes')) {
await placer(0, 6, 0, -9); await attendre(2500); await photo('salle');
await placer(-7, 0, -16, -1); await attendre(2000); await photo('departs');
await placer(-12.6, -1.6, -16, -1.6, 0.02); await attendre(1500); await photo('totem');
await placer(0, -4.9, 0, -9); await attendre(1500); await photo('jeux');
await placer(0, 19, 0, 9, 0.05); await attendre(2500); await photo('facade');
const jouables = await etat(() => window.__game.ctx.interactables.filter((i) => /Jouer à/.test(i.label)).map((i) => i.label));
ok(`bornes jouables : ${jouables.length} (${jouables.map((l) => l.replace('E — Jouer à ', '')).join(', ')})`, jouables.length === 4);
ok('plus d’anneau ni d’accès à l’arène en ville', await etat(() => !window.__game.ctx.interactables.some((i) => /haute fidélité|Arène de Bellecour/.test(i.label))));
// idées
await ouvrir('Proposer une idée'); await p.locator('#idees-text').fill('Un tramway qu’on peut conduire jusqu’à Perrache'); await p.locator('#idees-form button').click();
await p.locator('.idee').first().waitFor(); await attendre(500); await photo('idees');
ok('idée écrite, au nom du joueur', await etat(() => /tramway/.test(document.querySelector('.idee')?.textContent) && /Borne/.test(document.querySelector('.idee-meta b').textContent)));
await p.locator('#idees-close').click(); await attendre(1500); await photo('facade-idee');
// l'admin la marque faite → l'auteur (ici lui-même) est prévenu, puis plus jamais
execSync(`node -e "require('better-sqlite3')('${opt('base', 'data/vibevps.db')}').prepare('UPDATE players SET is_admin = 1 WHERE name = ?').run('${nom}')"`, { cwd: 'server' });
await ouvrir('Proposer une idée'); await attendre(900);
const mienne = p.locator('.idee', { has: p.locator('.idee-meta b', { hasText: nom }) }).first();
await mienne.locator('select').selectOption('fait'); await mienne.locator('input').fill('Ligne T1, en ligne aujourd’hui'); await photo('idees-admin'); await mienne.locator('.idee-admin button').first().click();
await p.locator('#avis').waitFor(); await attendre(400); ok('auteur prévenu', await etat(() => /dans le jeu/.test(document.querySelector('#avis').textContent))); await p.locator('#avis button').click();
await p.locator('[data-k="fait"]').click(); await attendre(500); await photo('realisees'); ok('créditée dans Réalisées', await etat((n) => new RegExp('Merci à.*' + n).test(document.querySelector('#idees-liste').textContent), nom));
await p.locator('#idees-close').click(); await placer(0, 14, 5.5, 9, 0.02); await attendre(1500); await photo('facade-fait');
// départs
await placer(-12.6, -6.6, -16, -6.6);
await ouvrir('Descentes à VTT'); await attendre(400); await photo('choix-vtt'); await choix(1); await photo('choix-vtt2'); await choix(1);
ok('VTT : en selle au départ', await etat(() => !!window.__game.ctx.vtt.etat)); await attendre(1500); await photo('vtt');
await etat(() => window.__game.ctx.vtt.descendre()); await attendre(500); await placer(-12, 0, -16, 0);
await ouvrir('Descentes à VTT'); await choix(2); await choix(2);
ok('VTT : guidage', await etat(() => !document.querySelector('#guide-hud').classList.contains('hidden')));
await ouvrir('Grands Prix'); await choix(1); await attendre(800); await photo('grand-prix');
ok('Grand Prix : course lancée', await etat(() => window.__game.ctx.courses.grandPrix.enCours()));
await p.locator('#abandon-course').click(); ok('Grand Prix : abandon', await etat(() => !window.__game.ctx.courses.grandPrix.enCours()));
await ouvrir('Courses en voiture'); await choix(1); await choix(1); await attendre(2500); await photo('choulans');
ok('Choulans : au volant, sur le pont', await etat(() => !!window.__game.controls.vehicle && window.__game.controls.position.y > 0.5));
await etat(() => window.__game.ctx.interactables.find((i) => /Couper le moteur/.test(i.label))?.action()); await attendre(500);
await ouvrir('Défis de Lyon'); await choix(1); await choix(1); ok('Parkour lancé', await etat(() => window.__game.ctx.courses.parkour?.enCours())); await attendre(1500); await photo('parkour'); await etat(() => window.__game.ctx.courses.parkour?.abandonner());
for (const [n, nom] of [[2, 'stand'], [3, 'pétanque'], [4, 'pêche']]) { await ouvrir('Défis de Lyon'); await choix(n); await choix(1); await attendre(1500); const d = await etat(() => { const g = window.__game, q = g.controls.position; return Math.min(...['stand', 'petanque', 'peche'].map((i) => { const o = g.ctx.pois.find((x) => x.id === i); return o ? Math.hypot(o.x - q.x, o.z - q.z) : 1e9; })); }); ok(`${nom} : sur place (${d.toFixed(1)} m)`, d < 6); }
await ouvrir('Grands Prix'); await choix(2); await choix(1); await attendre(1500); await photo('aerodrome');
await placer(-12.6, -6.6, -16, -6.6); await attendre(300);
await ouvrir('Entrer dans l’arène'); await attendre(6000); ok('arène : entré', await etat(() => !!window.__game.hifi.active)); await photo('arene');
await etat(() => window.__game.hifi.exit()); await attendre(800);
ok('arène : retour dans la salle', await etat(() => { const g = window.__game, [x, z] = g.ctx.arcadeRepere.monde(-12.6, -6.6), q = g.controls.position; return Math.hypot(q.x - x, q.z - z) < 2; }));
}
// armes
await etat(() => { const g = window.__game; g.controls.teleport(5, (g.ctx.terrainHeight(5, 11) ?? 0) + 0.1, 11, 1.5); g.controls.setLook(1.5, -0.05); });
for (const w of ['ak', 'pompe', 'marteau', 'baton', 'epee', 'dagues', 'bazooka', 'akimbo']) {
  await etat(`(() => { const g = window.__game; g.weapon.give('${w}'); g.weapon.select?.('${w}'); g.weapon.toggle(true); })()`); await attendre(1800);
  if (w === 'akimbo') { await etat(() => { const g = window.__game; g.state.pointerLocked = true; }); await p.mouse.move(500, 300); await p.mouse.down(); await attendre(700); await photo('arme-akimbo'); await p.mouse.up(); await p.mouse.down({ button: 'right' }); await attendre(700); await photo('arme-akimbo2'); await p.mouse.up({ button: 'right' }); } else await photo(`arme-${w}`);
}
console.log(rate || erreurs ? `${rate} raté(s), ${erreurs} erreur(s)` : 'TOUT EST BON');
await nav.close();
