// Banc de DÉMARRAGE (15/12/2026) : combien de temps l'onglet reste bloqué
// pendant la construction de la ville, et quelles étapes pèsent le plus.
// Profileur processeur (CDP) du chargement jusqu'au monde prêt ; tâches
// longues relevées dans la page. Usage :
//   node tools/banc-demarrage.mjs [--palier=bas] [--url=http://localhost:5173/]
//                                 [--fonction=buildRealCity] [--profondeur=1]
import fs from 'node:fs';

const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const PALIER = arg('palier', 'bas');
const URL = arg('url', 'http://localhost:5173/');
const FN = arg('fonction', 'buildRealCity');
const DEPTH = +arg('profondeur', 1);

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(([p]) => {
  localStorage.setItem('lyon_quality', p);
  localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr');
  localStorage.setItem('lyon_tuto_done', '1');
  window.__longues = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longues.push([Math.round(e.startTime), Math.round(e.duration)]); })
    .observe({ type: 'longtask', buffered: true });
}, [PALIER]);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
await cdp.send('Profiler.start');
const t0 = Date.now();
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'debug&meteo=clair', { waitUntil: 'load', timeout: 120000 });
// écran d'accueil (serveur de prod) : pseudo puis « Entrer »
const pseudo = page.locator('input[placeholder="Ton pseudo"]');
if (await pseudo.isVisible({ timeout: 30000 }).catch(() => false)) {
  await pseudo.fill('banc' + (Date.now() % 100000));
  await page.getByText('ENTRER DANS LA VILLE').click({ noWaitAfter: true });
}
const tEntree = Date.now() - t0;
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 900000, polling: 500 });
const pret = Date.now() - t0;
await page.waitForTimeout(3000);
const { profile } = await cdp.send('Profiler.stop');
const longues = await page.evaluate(() => window.__longues);
const etapes = await page.evaluate(() => window.__etapes ?? []);

// temps total (soi + descendants) de chaque nœud du profil
const dt = (profile.endTime - profile.startTime) / 1000 / Math.max(1, profile.samples.length); // ms par échantillon
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
for (const s of profile.samples) self.set(s, (self.get(s) ?? 0) + dt);
const total = new Map();
const tot = (id) => {
  if (total.has(id)) return total.get(id);
  const n = nodes.get(id);
  let t = self.get(id) ?? 0;
  for (const c of n.children ?? []) t += tot(c);
  total.set(id, t);
  return t;
};
for (const id of nodes.keys()) tot(id);
// enfants (cumulés par nom) des nœuds `FN`, sur `DEPTH` niveaux
const agg = new Map();
let fnTotal = 0;
const walk = (id, d) => {
  for (const c of nodes.get(id).children ?? []) {
    const n = nodes.get(c);
    const name = `${n.callFrame.functionName || '(anonyme)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    if (d === 1) agg.set(name, (agg.get(name) ?? 0) + total.get(c));
    if (d < DEPTH) walk(c, d + 1);
  }
};
for (const [id, n] of nodes) if (n.callFrame.functionName === FN) { fnTotal += total.get(id); walk(id, 1); }
const lst = [...agg].sort((a, b) => b[1] - a[1]).slice(0, 30);
console.log(`palier ${PALIER} — entrée à ${(tEntree / 1000).toFixed(1)} s, monde prêt en ${(pret / 1000).toFixed(1)} s`);
console.log(`tâches longues : ${longues.length}, la plus longue ${Math.max(0, ...longues.map((l) => l[1]))} ms, total ${longues.reduce((s, l) => s + l[1], 0)} ms`);
console.log(longues.filter((l) => l[1] > 1000).map(([s, d]) => `  à ${(s / 1000).toFixed(1)} s : ${(d / 1000).toFixed(1)} s`).join('\n'));
console.log('durée jusqu’à la pause suivante :');
etapes.forEach(([l, t], i) => console.log(`  ${(((etapes[i + 1]?.[1] ?? t) - t) / 1000).toFixed(2).padStart(6)} s  ${l}`));
console.log(`${FN} : ${(fnTotal / 1000).toFixed(1)} s — étapes :`);
for (const [n, t] of lst) console.log(`  ${(t / 1000).toFixed(2).padStart(6)} s  ${n}`);
await browser.close();
