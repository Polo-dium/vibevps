// Banc de l'entrée en ville de coco.png (world/cocoVille.js) : la cabine sonne,
// on décroche, on écoute ; la porte seul ; puis à deux, et le retour en ville.
//   node tools/banc-coco-ville.mjs [--out=/tmp/cv] [--palier=bas] [--duo] [--photos] [--tactile]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, a = (n) => process.argv.includes(`--${n}`);
const OUT = arg('out', '/tmp/cv'), URL0 = arg('url', 'http://localhost:5173/');
fs.mkdirSync(OUT, { recursive: true });
const nav = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'],
});
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let erreurs = 0;
const verif = (ok, quoi) => { if (!ok) erreurs++; console.log(ok ? '✓' : '✗', quoi); };
async function joueur(nom, leger) {
  const [width, height] = arg('size', a('tactile') ? '915x412' : '960x540').split('x').map(Number);
  const c = await nav.newContext({ viewport: { width, height }, hasTouch: a('tactile') }), p = await c.newPage();
  p.on('pageerror', (e) => { erreurs++; console.log(`[${nom}] erreur : ${e.message}`); });
  p.on('console', (m) => { if (/coco|shader|THREE.*rror/i.test(m.text()) && m.type() === 'error') { erreurs++; console.log(`[${nom}] ${m.text().slice(0, 500)}`); } });
  if (leger) await p.route('**/lyon-osm.json*', (r) => r.abort());
  await p.addInitScript((pal) => { localStorage.setItem('lyon_quality', pal); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); }, leger ? 'bas' : arg('palier', 'bas'));
  await p.goto(`${URL0}?debug&nocadre&${arg("query", "")}`, { timeout: 180_000 });
  const champ = p.locator('input[placeholder="Ton pseudo"]'); await champ.waitFor({ timeout: 300_000 });
  await champ.fill(nom); await p.locator('#name-go').click();
  await p.waitForFunction(() => window.__game?.cocoVille && window.__game.state?.auth, null, { timeout: 300_000 }); await attendre(3000);
  return { nom, p,
    // face à un point du repère de la cabine ou de la porte
    face: (ou, x, z, vx, vz, pitch = 0) => p.evaluate(([ou, x, z, vx, vz, q]) => { const v = window.__game.cocoVille, f = ou === 'porte' ? v.devant : v.local, [ax, az] = f(x, z), [bx, bz] = f(vx, vz), c = window.__game.controls; c.teleport(ax, (ou === 'porte' ? v.porte : v.cabine)[1] + 0.1, az, 0); c.setLook(Math.atan2(ax - bx, az - bz), q); }, [ou, x, z, vx, vz, pitch]),
    photo: async (f) => { await p.screenshot({ path: path.join(OUT, `${f}.png`), timeout: 120_000 }); console.log('capture', f); },
    ev: (f, x) => p.evaluate(f, x) };
}
const N = Math.floor(Math.random() * 900 + 100);
const A = await joueur(`Polo${N}`, a('procedurale'));
if (a('nuit')) await A.ev(() => { globalThis.__forcePhase = 0.75; });
if (a('photos')) {
  await A.face('cabine', 1.2, 4.6, 0, 0); await attendre(2500); await A.photo('1-cabine');
  await A.face('cabine', -9, 13, 0, 0); await attendre(2500); await A.photo('1-cabine-loin');
  await A.face('porte', 0.6, 7.5, 0, 0); await attendre(2500); await A.photo('2-porte');
  await A.face('porte', 1.2, 2.3, 0.2, 0, -0.05); await attendre(2500); await A.photo('2-porte-pres');
  await A.face('porte', -2.6, 1.3, -2.6, 0, -0.1); await attendre(2500); await A.photo('2-bouton');
}
// à pied, pour de vrai : on atteint les deux boutons, les murs arrêtent
const marche = async (ms) => { await A.ev(() => { window.__game.state.pointerLocked = true; }); await A.p.keyboard.down('KeyW'); let q = await A.ev(() => window.__game.controls.position.toArray()); for (let i = 0; i < 20; i++) { await attendre(ms); const n = await A.ev(() => window.__game.controls.position.toArray()); const fixe = i > 1 && Math.hypot(n[0] - q[0], n[2] - q[2]) < 0.02; q = n; if (fixe) break; } await A.p.keyboard.up('KeyW'); return q; };
for (const x of [-2.6, 2.6, 0]) {
  await A.face('porte', x, 5, x, 0); await attendre(800); const q = await marche(700);
  const d = await A.ev(([x, q]) => { const v = window.__game.cocoVille, [bx, bz] = v.devant(x, 0.05); return [Math.hypot(q[0] - bx, q[2] - bz), q[1] - v.porte[1]]; }, [x, q]);
  verif(d[0] < 1.1 && d[1] < 2, `on arrive au pied du mur à ${x} (${d[0].toFixed(2)} m, hauteur ${d[1].toFixed(2)})`);
}
await A.face('cabine', 0, 12, 0, 0); await A.ev(() => { window.__game.cocoVille.depuis = 60_000; });
await A.p.waitForFunction(() => window.__game.cocoVille.sonneries >= 2, null, { timeout: 40_000 }).then(() => verif(true, 'elle sonne'), () => verif(false, 'elle sonne'));
await A.face('cabine', 0.05, 0.75, 0, -0.4, -0.05); await attendre(1500);
verif(/Décrocher/.test(await A.ev(() => document.querySelector('#prompt')?.textContent ?? '')), 'l’action est proposée'); await A.photo('3-decrocher');
await A.ev(() => window.__game.cocoVille.decrocher()); await attendre(3500); await A.photo('4-allo');
await A.p.waitForFunction(() => window.__game.cocoVille.connu, null, { timeout: 60_000 }); verif(true, 'le rendez-vous est donné'); await attendre(800); await A.photo('4-rendez-vous');
if (a('tactile')) { // tourner la tête en partant de la pastille ne raccroche pas ; un toucher bref, si (essayé plus bas)
  const q = await A.ev(() => { const r = document.querySelector('#prompt').getBoundingClientRect(), y = window.__game.controls.yaw; return [r.x + 12, r.y + 12, y]; });
  const cdp = await A.p.context().newCDPSession(A.p), t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: q[1], id: 1 }] });
  await t('touchStart', q[0]); for (let i = 1; i < 9; i++) await t('touchMove', q[0] + i * 9); await t('touchEnd'); await attendre(500);
  verif(await A.ev(() => window.__game.cocoVille.appel), 'glisser depuis la pastille ne raccroche pas');
}
await A.p.waitForFunction(() => !window.__game.cocoVille.appel, null, { timeout: 60_000 }); verif(true, 'il raccroche'); await attendre(600);
verif(await A.ev(() => document.querySelectorAll('.pedalo-choix button').length === 4), 'il propose d’y aller'); await A.photo('4-on-y-va');
await A.p.locator('.pedalo-choix button').nth(0).click(); await attendre(1200); verif(await A.ev(() => !!document.querySelector('#guide-hud:not(.hidden)')), 'le guidage part');
if (!a('duo')) {
  await A.face('porte', 2.6, 1.1, 2.6, 0, -0.1); await attendre(1500);
  await A.ev(() => window.__game.cocoVille.appuyer(1)); await attendre(3200);
  verif(await A.ev(() => !!document.querySelector('.pedalo-choix')), 'seul : l’interphone propose'); await A.photo('5-seul');
  await A.p.locator('.pedalo-choix button').nth(1).click();
} else {
  const B = await joueur(`Fanchon${N}`, true);
  // (B est en ville procédurale, où la porte est ailleurs : on le pose par le réseau à côté de A)
  await A.face('porte', -2.6, 1.1, -2.6, 0); await attendre(1500);
  const pos = await A.ev(() => window.__game.controls.position.toArray());
  await B.ev((q) => window.__game.controls.teleport(q[0] + 4, q[1] + 0.2, q[2], 0), pos); await attendre(1500);
  await Promise.all([A.ev(() => window.__game.cocoVille.appuyer(0)), B.ev(() => window.__game.cocoVille.appuyer(1))]);
  await B.p.waitForFunction(() => window.__game?.coco?.s?.joueurs.length === 2, null, { timeout: 60_000 }).then(() => verif(true, 'les deux sont dans le même local'), () => verif(false, 'les deux sont dans le même local'));
}
await A.p.waitForFunction(() => window.__game?.coco?.s, null, { timeout: 60_000 }); await attendre(6000); await A.photo('6-dedans');
const e = await A.ev(() => ({ solo: window.__game.coco.s.solo, n: window.__game.coco.s.joueurs.length, x: window.__game.controls.position.x }));
verif(e.solo === !a('duo') && e.n === (a('duo') ? 2 : 1), `dans le local ${JSON.stringify(e)}`);
await A.ev(() => window.__game.coco.sortir()); await attendre(2500);
const d = await A.ev(() => { const v = window.__game.cocoVille, p = window.__game.controls.position; return Math.hypot(p.x - v.porte[0], p.z - v.porte[2]); });
verif(d < 8, `ressorti devant la porte (${d.toFixed(1)} m)`); await A.photo('7-dehors');
await A.ev(() => window.__game.cocoVille.entrer('solo')); await A.p.waitForFunction(() => window.__game.coco.s?.solo && window.__game.coco.k != null, null, { timeout: 60_000 }); await attendre(4000);
verif(await A.ev(() => { const c = window.__game.coco; return Math.abs(c.controls.position.y - c.y0) < 2.2; }), 'on peut y revenir'); await A.photo('8-retour');
console.log(erreurs ? `${erreurs} PROBLÈME(S)` : 'TOUT EST BON'); await nav.close(); process.exit(erreurs ? 1 : 0);
