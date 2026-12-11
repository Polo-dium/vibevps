#!/usr/bin/env node
// BANC PHOTO (11/12/2026) : photographie la VRAIE ville (lyon-osm.json) en
// des lieux fixes, au palier choisi, de jour et de nuit, pour comparer deux
// versions du rendu sans attendre une capture de Polo.
//
//   1. données : `git fetch origin osm-data && git show FETCH_HEAD:lyon-osm.json
//      > client/public/lyon-osm.json` (branche publiée par l'action osm-data)
//   2. `npm run dev` (serveur 3000 + Vite 5173)
//   3. `node tools/banc-photos.mjs [--url=http://localhost:5173]
//      [--out=banc] [--palier=eleve|moyen|bas] [--heures=jour,nuit]
//      [--lieux=bellecour,saintjean] [--size=1280x720] [--compare] [--frames=40]`
//
// --compare : portée fixe et deux rendus de la même pose. Le rendu sans
// regroupement est enregistré dans <out>/avant. CHROME_BIN force le navigateur.
// Playwright + Chrome (rendu logiciel SwiftShader en headless : lent, ~1 à
// 3 s par image en Élevé, mais fidèle). Écrit <out>/<lieu>-<heure>.jpg et
// <out>/stats.json (draw calls, triangles, portée par lieu).
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const URL = arg('url', 'http://localhost:5173');
const OUT = arg('out', 'banc');
const PALIER = arg('palier', 'eleve');
const FRAMES = Number(arg('frames', '40'));
if (!Number.isInteger(FRAMES) || FRAMES < 1) throw new Error('Nombre d’images invalide');
const HEURES = arg('heures', 'jour,nuit').split(',');
const [W, H] = arg('size', '1280x720').split('x').map(Number);

// Playwright : paquet local, sinon installation globale
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* global */ }
  const root = execSync('npm root -g').toString().trim();
  return import(path.join(root, 'playwright', 'index.mjs'));
}

// Lieux : point de vue = POI `from` (repéré par son id, position lue en jeu →
// suit l'échelle de la carte) + décalage (dx, dz) en mètres ; regard vers le
// POI `to`, ou cap `yaw` (rad, 0 = nord −z, sens trigo) ; tangage `pitch`.
// Ids : voir <out>/pois.json.
const LIEUX = {
  bellecour: { from: 'roi', dx: -150, dz: 70, to: 'roi', pitch: 0.03 },
  saintjean: { from: 'place-saint-jean', dx: -30, dz: 0, to: 'saint-jean', pitch: 0.16 },
  fourviere: { from: 'basilique', dx: 70, dz: 10, to: 'hotel-dieu', pitch: -0.07 },
  terreaux: { from: 'place-des-terreaux', dx: -45, dz: 0, to: 'opera', pitch: 0.06 },
  saintnizier: { from: 'saint-nizier', dx: 10, dz: 90, to: 'saint-nizier', pitch: 0.1 },
  pentes: { from: 'escalier-montee-de-la-grande-cote', dx: 0, dz: 0, to: 'place-des-terreaux', pitch: -0.05 },
  croixrousse: { from: 'marche-25', dx: 0, dz: 0, to: 'escalier-montee-du-boulevard', pitch: 0.02 },
  quais: { from: 'peniches', dx: -25, dz: 60, yaw: 0, pitch: 0.0 },
  carnot: { from: 'place-carnot', dx: 0, dz: -70, to: 'roi', pitch: 0.04 },
  tetedor: { from: 'roi', dx: 1309, dz: -2115, yaw: -0.65, pitch: 0.02 },
  partdieu: { from: 'crayon', dx: -110, dz: 85, to: 'crayon', pitch: 0.23 },
};
const choisis = (arg('lieux', '') || Object.keys(LIEUX).join(',')).split(',');

// main.js envPhase : les premiers 80 % du cycle sont en plein jour.
const CYCLE = 10 * 60 * 1000;
const HEURE = { jour: 0.3, soir: 0.78, nuit: 0.9 };

const { chromium } = await loadPlaywright();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const pair = process.argv.includes('--compare');
const stats = {}, before = {};
if (pair) fs.mkdirSync(path.join(OUT, 'avant'), { recursive: true });
for (const heure of HEURES) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) errs.push(m.text()); });
  const base = Math.floor(Date.now() / CYCLE) * CYCLE + (HEURE[heure] ?? 0.3) * CYCLE;
  // Fixer le soleil sans remplacer requestAnimationFrame (caméra figée sous certaines versions de Playwright).
  await page.addInitScript((t) => { Date.now = () => t; }, base);
  await page.addInitScript(([p]) => {
    localStorage.setItem('lyon_quality', p);
    localStorage.setItem('lyon_quality_manual', '1');
    localStorage.setItem('lyon_lang', 'fr');
    localStorage.setItem('lyon_tuto_done', '1');
  }, [PALIER]);
  const start = Date.now();
  await page.goto(`${URL}/?debug&meteo=clair`);
  await page.fill('input[placeholder="Ton pseudo"]', `Banc${Date.now() % 1e6}`);
  await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
  await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 600000 });
  console.log(heure, 'monde prêt en', Date.now() - start, 'ms');
  if (pair) await page.evaluate(() => { window.__game.state.tournage = true; });
  await page.waitForTimeout(8000);
  if (pair && !(await page.evaluate(() => window.__game.ctx.scene.children.some(o => o.isBatchedMesh)))) throw new Error('Regroupement indisponible');
  const pois = await page.evaluate(() => window.__game.ctx.pois.map((p) => ({ id: p.id, nom: p.nom, x: p.x, z: p.z })));
  fs.writeFileSync(path.join(OUT, 'pois.json'), JSON.stringify(pois, null, 1));
  for (const nom of choisis) {
    const L = LIEUX[nom];
    if (!L) continue;
    const from = pois.find((p) => p.id === L.from), to = L.to && pois.find((p) => p.id === L.to);
    if (!from || (L.to && !to)) { console.log(`· ${nom} : POI introuvable (voir ${OUT}/pois.json)`); continue; }
    const x = from.x + L.dx, z = from.z + L.dz;
    const yaw = to ? Math.atan2(-(to.x - x), -(to.z - z)) : L.yaw ?? 0;
    const r = await page.evaluate(async ([x, z, yaw, pitch, pair, frames]) => {
      const g = window.__game;
      const y = (g.ctx.terrainHeight?.(x, z) ?? 0) + 0.05;
      g.controls.teleport(x, y, z, yaw);
      g.controls.setLook(yaw, pitch);
      // quelques images pour la portée de vue, les tuiles, les avatars
      await new Promise((ok) => { let n = 0; const f = () => (++n > frames ? ok() : requestAnimationFrame(f)); f(); });
      // une image complète comptée (passe d'ombre + composeur), puis l'info
      // de three rendue à son fonctionnement normal
      const r = g.renderer;
      if (Math.hypot(g.camera.position.x - x, g.camera.position.z - z) > 10)
        throw new Error('Caméra éloignée du lieu demandé');
      const capture = (off) => {
        g.ctx.noBatches = off;
        r.info.autoReset = false; r.info.reset(); r.shadowMap.needsUpdate = true;
        g.post.render();
        const { calls, triangles: tris } = r.info.render;
        const photo = r.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
        return { calls, tris, y, view: g.ctx.viewDistance, photo };
      };
      try {
        const original = pair ? capture(true) : null;
        return { original, current: capture(false) };
      } finally {
        r.info.autoReset = true;
        g.ctx.noBatches = false;
      }
    }, [x, z, yaw, L.pitch ?? 0, pair, FRAMES]);
    const file = path.join(OUT, `${nom}-${heure}.jpg`);
    const save = (dest, { photo, ...metrics }) => {
      fs.writeFileSync(dest, Buffer.from(photo, 'base64'));
      return metrics;
    };
    if (pair) before[`${nom}-${heure}`] = save(path.join(OUT, 'avant', path.basename(file)), r.original);
    const metrics = save(file, r.current);
    stats[`${nom}-${heure}`] = metrics;
    const prefix = pair ? `${r.original.calls} → ` : '';
    console.log(`✔ ${file}  ${prefix}${metrics.calls} draw calls, ${(metrics.tris / 1e6).toFixed(2)} M triangles`);
    if (pair) fs.writeFileSync(path.join(OUT, 'avant', 'stats.json'), JSON.stringify(before, null, 1));
    fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 1));
  }
  if (errs.length) { console.error('Erreurs :', errs.slice(0, 8).join('\n')); process.exitCode = 1; }
  await page.close();
}
fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 1));
await browser.close();
