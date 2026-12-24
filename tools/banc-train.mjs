// LE TRAIN SANS ÉCRAN, joué en entier dans le cadre (monde.html) : quai de
// Lyon, tunnel, Chamonix, on descend ; avec --retour, le trajet inverse.
//   node tools/banc-train.mjs [--url=…] [--out=dossier] [--palier=bas] [--retour] [--abrege] [--depuis=chamonix] [--nocadre] [--entiere] [--query=…] (mémoire : deux mondes à la fois)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const OUT = arg('out', '/tmp/banc-train'), URL = arg('url', 'http://localhost:5173'), SEUL = process.argv.includes('--nocadre');
async function pw() { try { return await import('playwright'); } catch { return import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); } }
const { chromium } = await pw();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 720, height: 405 } });
page.on('pageerror', (e) => console.log('erreur de la page :', e.message));
page.on('console', (m) => { const t = m.text(); if (m.type() === 'warning' && /\[[a-zà-ÿ ]+\]/i.test(t)) console.log(t.slice(0, 400)); });
await page.addInitScript(([p]) => {
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
}, [arg('palier', 'bas')]);
// Deux mondes dans la même page : plus de 3 Go avec la ville entière, trop pour une
// petite machine. Par défaut on ne garde que Lyon autour de la Part-Dieu (--entiere sinon).
if (!process.argv.includes('--entiere')) await page.route('**/lyon-osm.json*', async (r) => {
  const j = await (await r.fetch()).json(), k = (j.scale ?? 1) > 0.9 ? 1 : 0.5, X = 2151 * k, Z = -311 * k, R = 900 * k;
  j.buildings = j.buildings.filter((b) => Math.hypot(b.p[0] - X, b.p[1] - Z) < R);
  await r.fulfill({ json: j });
});
const t0 = Date.now(), s = () => ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + ' s';
const depuis = arg('depuis', 'lyon') === 'chamonix' ? '&ville=chamonix' : '';
await page.goto(`${URL}/${SEUL ? '' : 'monde.html'}?debug&meteo=clair&${arg('query', 'noloin&nomatieres&nolidar&notoits')}${SEUL ? '&nocadre' : ''}${depuis}`);
const jeu = () => (SEUL ? [page.mainFrame()] : page.frames().filter((f) => f !== page.mainFrame()));
let A = null;
for (let k = 0; k < 100 && !A; k++) { A = jeu()[0]; await page.waitForTimeout(200); }
await A.fill('input[placeholder="Ton pseudo"]', `Train${Date.now() % 1e6}`);
await A.click('#name-go', { noWaitAfter: true, timeout: 120000 });
const pret = (f) => f.waitForFunction(() => window.__game?.ctx?.worldBound && window.__game.ctx.voyage && window.__game.ctx.rideFollow && window.__game.ctx.rangerArme, null, { timeout: 600000 });
await pret(A);
console.log(s(), 'monde de départ prêt');
let photo = 0;
const clic = async (nom) => { await page.screenshot({ path: path.join(OUT, `${String(++photo).padStart(2, '0')}-${nom}.jpg`), type: 'jpeg', quality: 82 }).catch((e) => console.log('photo', e.message)); };
const etat = (f) => f.evaluate(() => {
  const g = window.__game, T = g?.ctx?.trainVoyage; if (!g) return null;
  const p = g.controls.position;
  return { ville: new URLSearchParams(location.search).get('ville') ?? 'lyon', p: [p.x, p.y, p.z].map((v) => +v.toFixed(1)), T: T ? { d: +T.d.toFixed(1), v: +T.v.toFixed(1), fige: T.fige, etat: T.etat, sens: T.sens } : null };
}).catch(() => null);
const embarquer = (re) => jeu()[0].evaluate((r) => {
  const g = window.__game, it = g.ctx.interactables.find((i) => new RegExp(r).test(i.label ?? '') && (i.when?.() ?? true));
  if (!it) return 'pas de train';
  g.controls.teleport(it.x, (it.y ?? g.ctx.terrainHeight(it.x, it.z) + 1.2) - 1.1, it.z, 0);
  it.action();
  const T = g.ctx.trainVoyage;
  return { label: it.label, parti: !!T, place: T?.siege };
}, re);
async function trajet(re, vers) {
  console.log(s(), JSON.stringify(await embarquer(re)));
  await page.waitForTimeout(1500); await clic('quai');
  let vu = new Set(), t1 = Date.now(), ech = 0, trouT = 0, dernier = Date.now();
  for (let k = 0; k < 2400; k++) {
    await page.waitForTimeout(250);
    const f = jeu(), e = await etat(f[0]);
    trouT = Math.max(trouT, Date.now() - dernier); dernier = Date.now();
    if (k % 12 === 0) console.log(s(), f.length, 'page(s)', JSON.stringify(e));
    if (!e) continue;
    // --abrege : on saute le milieu du trajet (la pente et les virages sont vus aux deux bouts)
    if (process.argv.includes('--abrege')) await f[0].evaluate(() => {
      const T = window.__game?.ctx?.trainVoyage;
      if (!T || T.fige != null || T.etat !== 'route' || T.abrege) return;
      if (T.sens > 0 && T.d > 130 && T.D > 500) { T.abrege = true; T.d = T.D - 60; } else if (T.sens < 0 && T.d < 1490 && T.D > 500) { T.abrege = true; T.d = 260; }
    }).catch(() => {});
    const une = async (nom, si) => { if (si && !vu.has(nom)) { vu.add(nom); await clic(nom); console.log(s(), '→', nom, JSON.stringify(e)); } };
    if (e.ville !== vers) { await une('roule', e.T && e.T.d > 120); await une('tunnel', e.T?.fige != null); } else {
      if (!ech) { ech = Date.now(); console.log(s(), '→ ÉCHANGÉ', ((ech - t1) / 1000).toFixed(0), 's après le départ ; pire trou', trouT, 'ms'); await clic('echange'); }
      await une('sortie', e.T && e.T.fige == null && e.T.sens < 0);
      await une('vallee', e.T && e.T.d < 1500 && e.T.fige == null);
      if (e.T?.etat === 'arret') { await une('terminus', true); await f[0].evaluate(() => window.__game.ctx.trainVoyage?.descendre?.()); await page.waitForTimeout(1200); await clic('descendu'); console.log(s(), 'descendu', JSON.stringify(await etat(jeu()[0]))); return true; }
    }
    if (Date.now() - t1 > 420000) { console.log('trop long'); return false; }
  }
}
try {
  if (!depuis) { if (await trajet('Train pour Chamonix', 'chamonix') && process.argv.includes('--retour')) await trajet('Train pour Lyon', 'lyon'); } else await trajet('Train pour Lyon', 'lyon');
} finally { await browser.close(); }
