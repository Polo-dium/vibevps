// Banc du passage Lyon ↔ Monts d'Or EN VOLANT (world/parLesAirs.js), dans le cadre monde.html : jetpack plein nord,
// échange des deux pages, puis retour en avion plein sud. node tools/banc-airs.mjs [--out=dossier] [--palier=bas] [--seul]
// --seul : hors du cadre (la page change). Vraie carte requise, serveur + Vite lancés.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const OUT = arg('out', '/tmp/banc-airs'), PALIER = arg('palier', 'bas'), URL = arg('url', 'http://localhost:5173'), SEUL = process.argv.includes('--seul');
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fin = async (m) => { console.log(m); await browser.close(); process.exit(/ÉCHEC/.test(m) ? 1 : 0); };
process.on('unhandledRejection', (e) => fin(`ÉCHEC ${e?.message ?? e}`));
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('erreur de la page :', e.message));
page.on('console', (m) => { if (/\[(airs|cadre|voyage)\]/.test(m.text())) console.log(m.text()); });
await page.addInitScript(([p]) => { localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); }, [PALIER]);
const t0 = Date.now(), dit = (...m) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`, ...m);
await page.goto(`${URL}/${SEUL ? '?nocadre&' : 'monde.html?'}debug&meteo=clair&noloin&nomatieres&nofenetres&nobalcons&nolidar&noombres`);
const mondes = () => (SEUL ? [page.mainFrame()] : page.frames().filter((f) => f !== page.mainFrame()));
const attendre = async (fn, quoi, s = 400) => { for (let k = 0; k < s * 2; k++) { const r = await fn().catch(() => null); if (r) return r; await page.waitForTimeout(500); } await photo('echec'); await fin(`ÉCHEC : ${quoi}`); };
const photo = (n) => page.screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 82, timeout: 90000 }).catch((e) => console.log('photo', n, e.message));
const releve = (f) => f.evaluate(() => { const g = window.__game, p = g.controls.position, v = g.controls.vehicle, a = g.ctx.parLesAirs; return { ville: new URLSearchParams(location.search).get('ville') ?? 'lyon', attente: new URLSearchParams(location.search).get('cadre') === 'attente', p: [p.x, p.y, p.z].map(Math.round), vol: g.controls.flying, avion: !!v?.plane, vit: Math.round(v?.speed ?? 0), cap: +g.controls.yaw.toFixed(2), voile: +(a?.voile ?? -1).toFixed(2), demande: a?.demande, pret: a?.pret }; });
let A = await attendre(async () => mondes()[0], 'première page');
await A.fill('input[placeholder="Ton pseudo"]', `Airs${Date.now() % 1e6}`, { timeout: 120000 });
await A.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await A.waitForFunction(() => window.__game?.ctx?.parLesAirs, null, { timeout: 600000 }); await page.waitForTimeout(6000);
dit('Lyon prêt', JSON.stringify(await releve(A)), 'panneau', JSON.stringify(await A.evaluate(() => window.__game.ctx.parLesAirs.panneau)));
await A.evaluate(() => { const g = window.__game, q = g.ctx.parLesAirs.panneau; if (q) { g.controls.teleport(q.x - q.ux * 7 + q.uz * 1.5, q.y + 0.2, q.z - q.uz * 7 - q.ux * 1.5, Math.atan2(-q.ux, -q.uz)); } }); await page.waitForTimeout(3500); await photo('0-panneau');
await A.evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.ctx.parLesAirs.arriver({ t: 'jetpack', p: [-1030, 190, -1750], yaw: 0, pitch: -0.12 }); g.controls.setHover(true); g.controls.setTouchMove(1, 0); });
await page.waitForTimeout(6000); dit('en vol', JSON.stringify(await releve(A))); await photo('1-annonce');
await A.evaluate(() => { const g = window.__game, p = g.controls.position; p.z = -2320; });
if (!SEUL) { await attendre(async () => mondes().length === 2, 'préchargement', 60); dit('Monts d’Or en préchargement'); await attendre(async () => (await releve(A)).pret, 'monde prêt', 400); dit('prêt', JSON.stringify(await releve(A))); }
await A.evaluate(() => { window.__game.controls.position.z = -4150; }); await page.waitForTimeout(1500); dit('au bord', JSON.stringify(await releve(A))); await photo('2-bord');
const la = async (ville) => { const f = mondes(); if (!SEUL && f.length !== 1) return null; const r = await releve(f[0]).catch(() => null); return r?.ville === ville && !r.attente || r?.ville === ville && f.length === 1 ? r : null; };
const suivre = async (ville) => { await attendre(() => la(ville), `échange vers ${ville}`, 420); await attendre(async () => { const r = await la(ville); return r && (r.vol || r.avion); }, 'en vol à l’arrivée', 120); A = mondes()[0]; dit('→ ÉCHANGÉ', JSON.stringify(await releve(A))); };
await suivre('montsdor'); await photo('3-nuage'); await page.waitForTimeout(5000); await photo('4-monts-dor'); dit(JSON.stringify(await releve(A)));
await A.evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.controls.setTouchMove(0, 0); g.controls.setFlying(false); g.state.flying = false; g.ctx.parLesAirs.arriver({ t: 'jet', p: [1000, 760, 1600], yaw: Math.PI, cap: Math.PI, o: [0, 1, 0, 0], v: 120, g: 0.7, tp: true }); });
await page.waitForTimeout(3000); dit('avion', JSON.stringify(await releve(A))); await photo('5-avion');
const tenir = () => A.evaluate(() => { const v = window.__game.controls.vehicle, p = window.__game.controls.position; if (v) { v.orientation.set(0, 1, 0, 0); p.y = 760; if (p.z > 4300) p.z = 3000; } }).catch(() => {});
if (!SEUL) { let k = 0; await attendre(async () => { await tenir(); if (k++ % 30 === 0) dit('  ', JSON.stringify(await releve(A))); return (await releve(A)).pret; }, 'Lyon prêt', 600); dit('Lyon prêt', JSON.stringify(await releve(A))); }
await A.evaluate(() => { window.__game.controls.position.z = 4560; });
await suivre('lyon'); await page.waitForTimeout(3500); await photo('6-lyon'); dit(JSON.stringify(await releve(A)), page.url());
await fin('OK');
