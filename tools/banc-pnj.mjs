// Banc des PNJ causeurs dans le vrai jeu : se place devant chacun, ouvre le
// dialogue (le bonjour enregistré part) et photographie le visage qui parle ;
// puis l'annonce et le menu de l'enquête « Le gone de trop ».
//   npm run dev, puis node tools/banc-pnj.mjs [--pnj=guide,marchand] [--mission] [--enquete] [--palier=moyen] [--out=/tmp/pnj]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* global */ }
  const root = execSync('npm root -g').toString().trim();
  return import(path.join(root, 'playwright', 'index.mjs'));
}

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/pnj'), PNJ = arg('pnj', 'bouquiniste,supporter,guide,conducteur,marchand,marchande').split(',');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: Number(arg('largeur', 960)), height: Math.round(arg('largeur', 960) * 0.5625) } });
page.on('pageerror', (e) => console.log('ERREUR', e.message));
const CYCLE = 600000, base = Math.floor(Date.now() / CYCLE) * CYCLE + 0.3 * CYCLE;
await page.addInitScript(([t, p]) => {
  const d0 = Date.now(), vrai = Date.now.bind(Date);
  Date.now = () => t + (vrai() - d0) % 60000; // plein jour, l'heure avance
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); localStorage.setItem('lyon_age16', '1');
}, [base, arg('palier', 'moyen')]);
await page.goto(`${arg('url', 'http://localhost:5173')}/?debug&meteo=clair&voixtest`);
await page.fill('input[placeholder="Ton pseudo"]', `Banc${Math.floor(performance.now()) % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 600000 });
await page.waitForTimeout(9000);
await page.evaluate(() => { window.__game.state.age16 = true; });
const LIBELLE = { bouquiniste: 'Fouiller chez le bouquiniste', supporter: 'Kévin', guide: 'Lucie', conducteur: 'Marcel', marchand: 'avec le marchand', marchande: 'avec la marchande' };
for (const id of PNJ) {
  const pret = await page.evaluate(async ([id, libelle]) => {
    const { ctx, controls } = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms));
    const it = ctx.interactables.find((i) => i.label?.includes(libelle));
    if (!it) return { absent: ctx.interactables.map((i) => i.label).filter((l) => /Causer|bouqu/.test(l ?? '')) };
    controls.teleport(it.x + 1.2, ctx.terrainHeight(it.x + 1.2, it.z) + 0.1, it.z + 1.2, 0);
    await W(4000);
    window.__pnj = { it, id };
    if (id.startsWith('march')) { it.action(); document.querySelector('.tv-fin')?.click(); document.querySelector('.talk-close')?.click(); }
    const v = await Promise.race([ctx.visages[id](), W(60000)]).catch((e) => ({ err: e.message }));
    if (!v?.tete) return { visage: v?.err ?? 'pas prêt' };
    const t = v.tete(), g = 1.05;
    // en face de lui : on suit la direction du nez
    const o = ctx.scene.getObjectByProperty('uuid', '') ?? null; void o;
    const corps = (id === 'bouquiniste' ? ctx.tetesPnj.bouquiniste : null);
    void corps;
    const dx = it.x - t.x, dz = it.z - t.z, d = Math.hypot(dx, dz);
    const [ux, uz] = d > 0.7 ? [dx / d, dz / d] : [0.7, 0.7];
    controls.teleport(t.x + ux * g, t.y - 1.72, t.z + uz * g, 0);
    controls.setLook(Math.atan2(ux, uz), 0.02);
    await W(3500);
    it.action();
    return { tete: [t.x, t.y, t.z].map((q) => +q.toFixed(1)), texte: document.querySelector('#talk .talk-line')?.textContent };
  }, [id, LIBELLE[id]]);
  // la bouche pendant 4 s de parole
  const parole = await page.evaluate(async (id) => {
    const v = await window.__game.ctx.visages[id]?.().catch(() => null), max = { bouche: 0, sourire: 0 };
    for (let i = 0; i < 40 && v?.etat; i++) { const e = v.etat(); max.bouche = Math.max(max.bouche, e.bouche); max.sourire = Math.max(max.sourire, e.sourire); await new Promise((r) => setTimeout(r, 100)); }
    return max;
  }, id).catch((e) => e.message);
  await page.screenshot({ path: path.join(OUT, `${id}.png`) });
  console.log(id, JSON.stringify(pret), JSON.stringify(parole));
  // --mission : une réplique dite par le moteur du serveur (voir tools/voix/faux-moteur.mjs)
  if (process.argv.includes('--mission')) {
    console.log('  mission', JSON.stringify(await page.evaluate(async (id) => {
      const { ctx } = window.__game, v = await ctx.visages[id](), t0 = performance.now();
      const vus = [], f0 = window.fetch;
      window.fetch = async (...a) => { const r = await f0(...a); if (/tts/.test(a[0])) vus.push([a[0].slice(-26), r.status, r.headers.get('Content-Type'), Math.round(performance.now() - t0)]); return r; };
      window.__pnj.it.action();
      await new Promise((r) => setTimeout(r, 300));
      document.querySelector('.talk-quest').click();
      let bouche = 0, debut = 0, fin = 0;
      for (let i = 0; i < 160 && performance.now() - t0 < 25000; i++) { const b = v.etat().bouche; bouche = Math.max(bouche, b); if (b > 0.12) { debut ||= Math.round(performance.now() - t0); fin = Math.round(performance.now() - t0); } await new Promise((r) => setTimeout(r, 60)); }
      window.fetch = f0;
      return { vus, bouche: +bouche.toFixed(2), debut, fin, texte: document.querySelector('.talk-log').innerText.slice(0, 300) };
    }, id).catch((e) => e.message)));
  }
  await page.evaluate(() => { document.querySelector('.tv-fin')?.click(); document.querySelector('#talk:not(.hidden) .talk-close')?.click(); });
}
const suite = await page.evaluate(async () => {
  const q = window.__game.ctx.goneQuest;
  const s = q.suite();
  q.montrer();
  await new Promise((r) => setTimeout(r, 600));
  return { step: q.state(), texte: s?.texte, buts: s?.buts.map((b) => [b.nom, b.lieu && Math.round(b.lieu.x)]) };
});
console.log('enquête', JSON.stringify(suite));
await page.screenshot({ path: path.join(OUT, 'enquete.png') });
await page.evaluate(async () => { [...document.querySelectorAll('.pedalo-choix button')][0].click(); await new Promise((r) => setTimeout(r, 3000)); });
await page.screenshot({ path: path.join(OUT, 'guide.png') });
// --enquete : accepter les cartes chez Gaspard → encart, repères et GPS vers le premier mur
if (process.argv.includes('--enquete')) {
  console.log('étape 1', JSON.stringify(await page.evaluate(async () => {
    const { ctx, controls } = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms));
    ctx.guide.stop();
    const it = ctx.interactables.find((i) => i.label?.includes('bouquiniste'));
    controls.teleport(it.x + 1.2, 0.1, it.z + 1.2, 0);
    await W(1500);
    it.action();
    await W(1500);
    document.querySelector('.talk-acts button').click();
    await W(3500);
    document.querySelector('#talk:not(.hidden) .talk-close')?.click();
    await W(3000);
    const g = ctx.goneQuest;
    return { step: g.state().step, buts: g.suite().buts.map((b) => b.nom), guide: ctx.guide.active?.label, reperes: ctx.mapMarks.filter((m) => m.emoji === '🃏' && !m.hidden).map((m) => m.label) };
  })));
  await page.screenshot({ path: path.join(OUT, 'etape1.png') });
}
await browser.close();
