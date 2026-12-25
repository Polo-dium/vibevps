// Banc de l'acte I du fort : joue « Le dernier rempart » du briefing au lever du jour, tireur automatique.
//   npm run dev, puis node tools/banc-rempart.mjs [--palier=bas] [--out=/tmp/rempart] [--de=portail|boule] [--tactile]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const OUT = arg('out', '/tmp/rempart'), DE = arg('de', 'debut'), vite = +arg('vite', 5); fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
process.on('uncaughtException', async (e) => { console.log('ARRÊT', e.message.slice(0, 400)); await browser.close(); process.exit(1); });
const page = await browser.newPage({ viewport: { width: 854, height: 480 }, hasTouch: process.argv.includes('--tactile') });
let erreurs = 0;
page.on('pageerror', (e) => { erreurs++; console.log('ERREUR', e.message, e.stack?.split('\n')[1]); });
page.on('console', (m) => { if (m.type() === 'error' && /fort|THREE|shader/i.test(m.text())) { erreurs++; console.log('CONSOLE', m.text().slice(0, 400)); } });
await page.addInitScript(([p, de]) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_arcade_tutorial_v1: '3', lyon_fort: JSON.stringify({ acte: 0, etape: 4, radar: 2, cle: 3, souche: 2, r: { debut: 0, portail: 1, boule: 2 }[de] }) })) localStorage.setItem(k, v); }, [arg('palier', 'bas'), DE]);
await page.goto(`${arg('url', 'http://127.0.0.1:5173')}/?debug&meteo=clair&ville=montsdor&nocadre`);
await page.fill('input[placeholder="Ton pseudo"]', `Rempart${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.fort && window.__game.ctx.worldBound, null, { timeout: 400000 }); await page.waitForTimeout(4000);
await page.evaluate((n) => { const g = window.__game, A = g.ctx.fort.histoire.acte1; g.state.pointerLocked = true; [...document.querySelectorAll('button')].filter((b) => /^[×✕]$/.test(b.textContent.trim()) && b.offsetParent).forEach((b) => b.click());
  window.__pas = 0; g.ctx.updatables.push(() => { for (let i = 0; i < window.__pas; i++) { A.tick(0.05); A.ciel.tick(0.05); window.__auto?.(); } }); window.__n = n; }, vite);
const f = (code) => page.evaluate(`(async () => { const g = window.__game, ctx = g.ctx, F = ctx.fort, A = F.histoire.acte1, S = F.histoire.etat, CZ = -262, W = (ms) => new Promise((r) => setTimeout(r, ms)), finir = async () => { await W(400); for (let i = 0; i < 500 && (F.gens.occupe() || F.histoire.enScene()); i++) { F.gens.passer(); await W(150); } }, att = async (c, s = 120) => { for (let i = 0; i < s * 5; i++) { if (c()) return true; await W(200); } return false; }; ${code} })()`);
const ok = (nom, v, bon = v === true) => { if (!bon) erreurs++; console.log(bon ? '✔' : '✘', nom, bon ? (v === true ? '' : JSON.stringify(v)) : JSON.stringify(v)); };
const photo = (n) => page.screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });

if (DE === 'debut') {
  await f("F.aller('pupitre'); await W(2500); F.emettre('parler', 'brindas');"); await page.waitForTimeout(1500); await photo('1-briefing'); await f('await finir()'); ok('briefing donné', await f('return S.r'), (await f('return S.r')) === 1);
}
if (DE !== 'boule') {
  await f("F.aller('garde'); await W(2500); F.emettre('parler', 'mornant');"); await page.waitForTimeout(1200); await photo('2-mornant'); await f('await finir()'); ok('le portail s’ouvre, l’attente commence', await f('return A.phase'), (await f('return A.phase')) === 'vagues');
  await f("g.controls.teleport(-383, 527.4, CZ + 4, 0.6);"); await page.waitForTimeout(1500); await photo('3-nuit');
  // un tireur moyen : une fléchette toutes les 0,42 s, au plus près des habitants ou de soi
  await f(`let t = 0; window.__auto = () => { t -= 0.05; if (A.phase !== 'vagues' || t > 0) return; t = 0.42; const q = ctx.playerPos(); const L = A.Z.filter((z) => z.actif && !z.dort && Math.hypot(z.g.position.x - q.x, z.g.position.z - q.z) < 60); if (!L.length) return; const pr = (z) => Math.min(Math.hypot(z.g.position.x - q.x, z.g.position.z - q.z), ...A.hab.filter((h) => h.etat === 'court').map((h) => Math.hypot(h.g.position.x - z.g.position.x, h.g.position.z - z.g.position.z))); L.sort((a, b) => pr(a) - pr(b)); const z = L[0]; if (Math.random() < 0.75) z.touche({ point: z.g.position.clone().setY(z.g.position.y + 1.2) }); };`);
  for (let v = 0; v < 3; v++) {
    await f(`window.__pas = window.__n; await att(() => A.M.vague === ${v} && A.hab.length > ${v * 3} && A.M.sortis >= 5, 200); window.__pas = 0; const h = A.hab.filter((h) => h.etat === 'court').at(-1) ?? A.hab.at(-1), p = h.g.position, z = A.Z.filter((z) => z.actif && !z.dort).sort((a, b) => a.g.position.distanceTo(p) - b.g.position.distanceTo(p))[0]; const a = z ? Math.atan2(z.g.position.x - p.x, z.g.position.z - p.z) : 0; g.controls.teleport(p.x - Math.sin(a) * 6, F.base(p.x - Math.sin(a) * 6, p.z - Math.cos(a) * 6) + 0.2, p.z - Math.cos(a) * 6, 0); g.controls.setLook(a + Math.PI, -0.04);`);
    await page.waitForTimeout(2500); await photo(`4-vague${v + 1}`);
    await f(`g.controls.teleport(-384, 527.4, CZ + 3, 1.2); window.__pas = window.__n; await att(() => A.M.vague > ${v} || A.phase !== 'vagues', 300); window.__pas = 0;`);
    console.log('  ', JSON.stringify(await f('return [A.M.t.toFixed(0) + " s", A.M.sauves + " sauvés", A.M.touches + " touchés", A.M.endormis + " endormis", A.M.sortis + " sortis", g.ctx.__pv]')));
  }
  ok('tout le monde est passé', await f('return A.phase'), (await f('return A.phase')) === 'rentre'); await f("const z = A.Z.filter((z) => z.dort > 1 && z.actif)[0]; if (z) { const p = z.g.position; g.controls.teleport(p.x + 4, F.base(p.x + 4, p.z + 3) + 0.2, p.z + 3, 0); g.controls.setLook(Math.atan2(4, 3), -0.35); await W(1500); }"); await photo('5-ronfleurs');
  await f("window.__auto = null; g.controls.teleport(-356, 527.4, CZ, 1.57); g.controls.setLook(1.57, 0);"); await page.waitForTimeout(1500); await photo('6-fermeture');
  ok('la porte se ferme', await f("return att(() => F.portes.portail.k < 0.05, 60)")); await f("g.controls.teleport(-330, 527.4, CZ + 1.5, 0); g.controls.setLook(0.5, 0);"); await page.waitForTimeout(1500); await photo('7-abri');
  await f('await finir()'); await f('await att(() => S.r === 2 && A.phase === "ciel", 60); await finir()'); ok('on attend le joueur à la boule', await f('return S.r'), (await f('return S.r')) === 2);
}
await f("F.appeler('verre', F.P.YR); F.aller('ronde'); await W(2500); F.emettre('parler', 'octave');"); await page.waitForTimeout(1500); await photo('8-octave'); await f('await finir()');
ok('le poste s’allume', await f("const p = A.ciel.POSTE; g.controls.teleport(p[0] - 1.2, p[1] + 0.1, p[2] - 0.6, 0); await W(1500); const it = ctx.interactables.find((i) => /poste/.test(i.label) && i.when?.()); it?.action(); await W(800); return A.phase === 'tir'"));
await f(`window.__auto = () => { const J = A.ciel.partie(); if (!J || window.__libre) return; const L = J.liste.filter((c) => c.etat === 'vole'); if (!L.length) return; const c = L[0], e = c.e.tete.position, q = ctx.camera.position; g.controls.setLook(Math.atan2(-(e.x - q.x), -(e.z - q.z)), Math.atan2(e.y - q.y, Math.hypot(e.x - q.x, e.z - q.z))); ctx.camera.lookAt(e); ctx.camera.updateMatrixWorld(); if (J.verrou > 0.4 && J.repos < -0.5) A.ciel.tirer(); };`);
await f("window.__pas = 2; await att(() => A.ciel.partie()?.tires >= 2, 200); window.__pas = 0; await W(300)"); await photo('9-tir');
await f("window.__pas = 1; await att(() => A.ciel.partie()?.bons >= 2, 200); window.__pas = 0; for (let i = 0; i < 6; i++) A.ciel.tick(0.02)"); await photo('10-eclat');
await f("window.__libre = true; window.__pas = 3; await att(() => A.ciel.partie()?.coups >= 1, 300); window.__pas = 0; g.controls.setLook(Math.atan2(-(2559 + 180), -(8968 + 262)), 0.03); await W(700);"); await photo('11-cloche');
ok('la Cloche encaisse', await f('return A.ciel.partie()?.coups >= 1'));
await f("window.__libre = false; window.__pas = window.__n; await att(() => !A.ciel.enCours(), 500); window.__pas = 0"); ok('ciel vide', await f('return A.phase'), (await f('return A.phase')) === 'aube');
await f("g.controls.setLook(Math.atan2(-(2559 + 180), -(8968 + 262)), 0.05)"); await f('window.__pas = 6; await att(() => g.state.phaseImposee < 0.5 && g.state.phaseImposee > 0.02, 200); window.__pas = 0'); await photo('12-aube'); await f('await finir()'); await page.waitForTimeout(6000); await photo('13-carton');
ok('acte I fini', await f('await att(() => S.r === 3 && !A.phase, 60); return S.r === 3 && !A.phase && g.state.phaseImposee == null')); ok('récompense notée', await f("return fetch('/api/quests', { headers: { Authorization: 'Bearer ' + g.state.auth.token } }).then((r) => r.ok)"));
console.log(erreurs ? `${erreurs} erreur(s)` : 'Tout est joué.'); await browser.close(); process.exit(erreurs ? 1 : 0);
