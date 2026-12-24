// Banc des passants dans le vrai jeu : ce qu'ils disent (sons joués, volume, lèvres),
// puis on en aborde un de chaque sorte (marcheur, duo, groupe, solitaire) : arrêt,
// demi-tour vers le joueur, dialogue, au revoir, reprise.
//   npm run dev, puis node tools/banc-passants.mjs [--palier=moyen] [--out=/tmp/passants]
//   [--sortes=groupe,solo,marcheur,duo | rien] [--query=noloin&nomatieres] (mémoire)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const pw = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/passants');
fs.mkdirSync(OUT, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
page.on('pageerror', (e) => console.log('ERREUR', e.message));
page.on('requestfailed', (r) => /voix/.test(r.url()) && console.log('ÉCHEC', r.url()));
const vus = [];
page.on('response', (r) => { if (/voix\/passants/.test(r.url())) vus.push([r.url().split('/').pop(), r.status(), r.headers()['content-type']]); });
const CYCLE = 600000, base = Math.floor(Date.now() / CYCLE) * CYCLE + 0.3 * CYCLE;
await page.addInitScript(([t, p]) => {
  const d0 = Date.now(), vrai = Date.now.bind(Date);
  Date.now = () => t + (vrai() - d0) % 60000;
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); localStorage.setItem('lyon_age16', '1');
  if (p !== 'micro') window.SpeechRecognition = class { start() { setTimeout(() => this.onend?.(), 4000); } stop() { this.onend?.(); } abort() {} };
}, [base, arg('palier', 'moyen')]);
await page.goto(`${arg('url', 'http://localhost:5173')}/?debug&meteo=clair&voixtest&${arg('query', 'noloin&nomatieres')}`);
await page.fill('input[placeholder="Ton pseudo"]', `Banc${Math.floor(performance.now()) % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 600000 });
await page.waitForTimeout(12000);
await page.evaluate(() => { window.__game.state.age16 = true; });
// un tour ailleurs : les passants sculptés sont remplacés par les avatars
await page.evaluate(async () => {
  const { ctx, controls } = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms));
  await W(15000);
  for (const id of ['basilique', 'cathedrale-saint-jean', 'terreaux']) { const q = ctx.pois.find((p) => p.id === id) ?? ctx.pois[3]; controls.teleport(q.x + 25, ctx.terrainHeight(q.x + 25, q.z) + 0.2, q.z, 0); await W(5000); }
});
const sortes = arg('sortes', 'groupe,solo,marcheur,duo').split(',').filter((q) => q !== 'rien');
for (const sorte of sortes) {
  const r = await page.evaluate(async (sorte) => {
    const { ctx, controls } = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms)), P = ctx.passersby;
    const trouver = () => P.people.find((q) => q.h.group.visible && (!ctx.PBAS && true) && (sorte === 'groupe' ? q.scene?.kind === 'groupe' : sorte === 'solo' ? q.scene?.kind === 'solo' : sorte === 'duo' ? q.buddy : !q.scene && !q.buddy && !q.lead));
    const p = trouver();
    if (!p) return { absent: sorte };
    const pres = () => {
      const g = p.h.group, a = p.scene ? Math.atan2(g.position.x - p.scene.x, g.position.z - p.scene.z) : g.rotation.y + Math.PI;
      const ux = Math.sin(a), uz = Math.cos(a), x = g.position.x + ux * 1.5, z = g.position.z + uz * 1.5;
      controls.teleport(x, g.position.y + 0.05, z, 0);
      controls.setLook(Math.atan2(ux, uz), -0.02);
    };
    let it;
    for (let i = 0; i < 40; i++) { pres(); await W(120); it = ctx.interactables.find((q) => /^Parler (au|à)/.test(q.label ?? '') && q.when?.()); if (it) break; }
    if (!it) return { sorte, pasDeCible: true };
    const label = it.label, pos0 = p.h.group.position.clone();
    it.action();
    await W(2500);
    const g = p.h.group, v = await ctx.visages[P.qui(p)]?.().catch(() => null);
    let bouche = 0;
    for (let i = 0; i < 20; i++) { bouche = Math.max(bouche, v?.etat?.().bouche ?? 0); await W(80); }
    const c = window.__game.camera ?? ctx.camera;
    const e = Math.atan2(g.position.x - c.position.x, g.position.z - c.position.z) - g.rotation.y;
    window.__p = p;
    return { sorte, label, qui: P.qui(p), avatar: !!p.h.isAvatar, bouge: +g.position.distanceTo(pos0).toFixed(2), ecartRegard: +Math.atan2(Math.sin(e), Math.cos(e)).toFixed(2), bouche: +bouche.toFixed(2), barre: document.querySelector('#talk-voix')?.innerText, panneau: !document.querySelector('#talk').classList.contains('hidden'), ensuite: it.label };
  }, sorte);
  console.log(JSON.stringify(r));
  await page.screenshot({ path: path.join(OUT, `${sorte}.png`) });
  if (r.absent || r.pasDeCible) continue;
  console.log('  au revoir', JSON.stringify(await page.evaluate(async () => {
    const { ctx } = window.__game, p = window.__p, a = p.h.group.position.clone();
    ctx.interactables.find((q) => /^Dire au revoir/.test(q.label ?? ''))?.action();
    await new Promise((r) => setTimeout(r, 3000));
    return { hold: p.hold, parle: !!ctx.passersby.parle, barre: !document.querySelector('#talk-voix').classList.contains('hidden'), avance: +p.h.group.position.distanceTo(a).toFixed(2) };
  })));
}
// les petites phrases : à deux pas de quelqu'un, chaque moment (« fuite » deux fois : une
// seule phrase). Rendu coupé : à 2 images/s, on raterait la plupart des mouvements de lèvres.
console.log('phrases', JSON.stringify(await page.evaluate(async () => {
  const { ctx, controls, post } = window.__game, P = ctx.passersby, l = [], W = (ms) => new Promise((r) => setTimeout(r, ms));
  const rendre = post.render; post.render = () => {};
  for (const m of ['jour', 'jour', 'nuit', 'pluie', 'fuite', 'fuite', 'jour']) {
    const c = controls.position, d = (q) => q.h.group.position.distanceTo(c);
    const p = P.people.filter((q) => q.h.group.visible && q.h.isAvatar).sort((a, b) => d(a) - d(b))[0] ?? P.people[0];
    const g = p.h.group.position; controls.teleport(g.x + 2.2, g.y + 0.05, g.z, Math.PI / 2);
    await W(400);
    P.dire(p, m);
    let b = 0, debut = null, n = 0; const t0 = performance.now();
    while (performance.now() - t0 < 5000) {
      const k = (await p.h.group.userData.visage)?.etat().bouche ?? 0;
      if (k > 0.05 && debut == null) debut = Math.round(performance.now() - t0);
      b = Math.max(b, k); n++; await W(30);
    }
    l.push([m, P.qui(p), 'bouche ' + b.toFixed(2), 'dès ' + debut + ' ms', n]);
  }
  post.render = rendre;
  return l;
})));
console.log('fichiers', JSON.stringify(vus));
await browser.close();
