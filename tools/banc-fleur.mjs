// Banc de l'acte II du fort : joue « La fleur qui chante » du briefing au laboratoire.
//   npm run dev, puis node tools/banc-fleur.mjs [--palier=bas] [--out=/tmp/fleur] [--de=vol|bloc|labo] [--tactile]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const OUT = arg('out', '/tmp/fleur'), DE = arg('de', 'debut'), vite = +arg('vite', 5); fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
process.on('uncaughtException', async (e) => { console.log('ARRÊT', e.message.slice(0, 400)); await browser.close(); process.exit(1); });
const page = await browser.newPage({ viewport: { width: 854, height: 480 }, hasTouch: process.argv.includes('--tactile') });
let erreurs = 0;
page.on('pageerror', (e) => { erreurs++; console.log('ERREUR', e.message, e.stack?.split('\n')[1]); });
page.on('console', (m) => { if (m.type() === 'error' && /fort|THREE|shader/i.test(m.text())) { erreurs++; console.log('CONSOLE', m.text().slice(0, 400)); } });
await page.addInitScript(([p, de]) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_talk_compact: '0', lyon_arcade_tutorial_v1: '3', lyon_fort: JSON.stringify({ acte: 0, etape: 4, radar: 2, cle: 3, souche: 2, r: 3, rVu: 1, c: { debut: 0, vol: 1, bloc: 2, labo: 3 }[de], cE: de === 'bloc' ? 3 : 0 }) })) localStorage.setItem(k, v); }, [arg('palier', 'bas'), DE]);
await page.goto(`${arg('url', 'http://127.0.0.1:5173')}/?debug&meteo=clair&ville=montsdor&nocadre`);
await page.fill('input[placeholder="Ton pseudo"]', `Fleur${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.fort && window.__game.ctx.worldBound, null, { timeout: 400000 }); await page.waitForTimeout(4000);
await page.evaluate((n) => { const g = window.__game, A = 0; g.state.pointerLocked = true; [...document.querySelectorAll('button')].filter((b) => /^[×✕]$/.test(b.textContent.trim()) && b.offsetParent).forEach((b) => b.click());
  window.__n = n; }, vite);
const f = (code) => page.evaluate(`(async () => { const g = window.__game, ctx = g.ctx, F = ctx.fort, A = F.histoire.acte2, S = F.histoire.etat, CZ = -262, W = (ms) => new Promise((r) => setTimeout(r, ms)), finir = async () => { await W(400); for (let i = 0; i < 500 && (F.gens.occupe() || F.histoire.enScene()); i++) { F.gens.passer(); await W(150); } }, att = async (c, s = 120) => { for (let i = 0; i < s * 5; i++) { if (c()) return true; await W(200); } return false; }; ${code} })()`);
const ok = (nom, v, bon = v === true) => { if (!bon) erreurs++; console.log(bon ? '✔' : '✘', nom, bon ? (v === true ? '' : JSON.stringify(v)) : JSON.stringify(v)); };
const photo = (n) => page.screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });


if (DE === 'debut') {
  await f("F.aller('pupitre'); await W(2500); F.emettre('parler', 'brindas'); await att(() => F.ecran.image, 20) || (F.gens.passer(), await att(() => F.ecran.image, 20)); g.controls.setLook(0, 0.1);"); await page.waitForTimeout(2500); await photo('1-coco');
  await f('await finir(); await att(() => S.c === 1, 20)'); ok('briefing donné', await f('return S.c'), (await f('return S.c')) === 1);
}
if (DE === 'debut' || DE === 'vol') {
  if (DE === 'vol') await f("F.aller('avion'); await W(2500)"); else await f("F.aller('hangar'); await W(3000)");
  ok('le Rafale est là', await f('return att(() => F.rafale, 60)'));
  await f("g.state.inventory.push('brevet-rc', 'brevet-avion'); F.rafale.piloter(); await W(1500); const E = g.ctx.camera.rotation.constructor; window.__ou = [-300, 1200, 2600]; window.__haut = setInterval(() => { const v = g.controls.vehicle; if (!v) return; const [x, y, z] = window.__ou; g.controls.position.set(x, y, z); v.speed = 160; v.throttle = 0.7; v.orientation.setFromEuler(new E(0.03, 0, 0, 'YXZ')); }, 40); await W(1500);");
  ok('en vol', await f('return F.rafale.auVol()'));
  await f("await att(() => g.state.cadransFous != null, 120); const v = g.controls.vehicle; v.thirdPerson = false; await W(6000)"); await photo('2-cadrans'); ok('les cadrans mentent', await f('return g.state.cadransFous != null'));
  console.log('  ', await f("return [g.state.cadransFous, document.getElementById('plane-instruments')?.textContent]"));
  await f("await finir(); window.__ou = [-986, 1100, 420]"); ok('premier écho', await f('return att(() => S.cE & 1, 40)')); await photo('3-echo'); await f('await finir()');
  await f("window.__ou = [189, 900, -3100]"); ok('second écho', await f('return att(() => (S.cE & 3) === 3, 40)')); await f('await att(() => S.c === 2, 5); await finir(); await att(() => S.c === 2, 60)'); ok('cap sur Couzon', await f('return S.c'), (await f('return S.c')) === 2);
  console.log(erreurs ? `${erreurs} erreur(s)` : 'Vol joué (la suite : --de=bloc, puis --de=labo).'); await browser.close(); process.exit(erreurs ? 1 : 0);
}
if (DE !== 'labo') {
  const la = "const B = ctx.bivouacCouzon, C = B.centre, L = B.fleur;";
  await f(`${la} g.controls.teleport(C.x - 1.6, L.y - 0.8, C.z + 0.4, 0); await W(3500); g.controls.setLook(Math.atan2(-(L.x - C.x + 1.6), -(L.z - C.z - 0.4)), -0.05);`); await page.waitForTimeout(9000); await photo('4-bivouac');
  await f(`${la} const z = A.gens.zephyrin; g.controls.teleport(z.x + 1.3, z.y + 0.05, z.z + 0.9, 0); g.controls.setLook(Math.atan2(1.3, 0.9), -0.02); await W(1500);`); await photo('5-zephyrin'); await f("g.controls.setLook(Math.atan2(1.3, 0.9), 0.4); g.ctx.camera.zoom = 4; g.ctx.camera.updateProjectionMatrix(); await W(900)"); await photo('5b-tete'); await f("g.ctx.camera.zoom = 1; g.ctx.camera.updateProjectionMatrix()");
  await f('A.rencontre()'); await page.waitForTimeout(1500); await photo('6-parle'); await f('await finir()'); ok('rencontre', await f('return att(() => S.cZ === 1, 20)'));
  await f(`${la} g.controls.teleport(L.x - 1.6, L.y - 0.9, L.z + 2.2, 0); await W(800); const it = ctx.interactables.find((i) => /Répondre à la fleur/.test(i.label ?? '')); it?.action(); await W(1600);`); ok('le jeu s’ouvre', await f("return !!document.getElementById('fleur-jeu')")); await photo('7-fleur');
  await f("await att(() => /À toi/.test(document.getElementById('fleur-jeu')?.textContent ?? ''), 30); A.appui(0); await W(1100); A.appui(1); await finir(); await att(() => /À toi/.test(document.getElementById('fleur-jeu')?.textContent ?? ''), 60);"); ok('une faute, elle recommence', await f('return A.jeu?.fautes'), (await f('return A.jeu?.fautes')) === 1);
  for (const air of [[0, 2, 3], [3, 2, 1, 2], [0, 1, 2, 3, 2]]) { await f(`await att(() => /À toi/.test(document.getElementById('fleur-jeu')?.textContent ?? ''), 90); await W(700); for (const n of ${JSON.stringify(air)}) { A.appui(n); await W(260); }`); if (air[0] === 3) await photo('8-air2'); await f('if (A.jeu) await finir()'); }
  await f(`${la} g.controls.teleport(C.x + 1.4, L.y - 0.9, C.z - 0.6, 0); g.controls.setLook(Math.atan2(1.3, -1.95), -0.12)`); await page.waitForTimeout(1500); await photo('9-lucette'); await f('await finir(); await att(() => S.c === 3, 60); await finir()'); ok('pétale', await f('return S.c'), (await f('return S.c')) === 3); await page.waitForTimeout(1200); await photo('10-retour');
  await f("document.querySelector('.pedalo-choix button')?.click(); await W(6500)"); ok('au laboratoire', await f("return F.salle?.id"), (await f("return F.salle?.id")) === 'labo');
}
if (DE === 'labo') await f("F.aller('labo'); await W(3000)");
await f("F.emettre('parler', 'vernaison'); await W(2500)"); await photo('11-labo'); await f('await finir()'); ok('acte II fini', await f('return att(() => S.c === 4, 60)')); await page.waitForTimeout(2500); await photo('12-carton'); await page.waitForTimeout(6000);
await f("F.aller('pupitre'); await W(1500); F.emettre('parler', 'brindas'); await finir()"); ok('le mot du général', await f('return att(() => S.cVu === 1, 20)'));
ok('heure rendue', await f('return g.state.phaseImposee == null && g.state.cadransFous == null'));
console.log(erreurs ? `${erreurs} erreur(s)` : 'Tout est joué.'); await browser.close(); process.exit(erreurs ? 1 : 0);
