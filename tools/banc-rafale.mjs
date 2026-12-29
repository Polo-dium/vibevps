// Banc du Rafale : le modèle seul (client/banc-rafale.html), sous toutes les coutures.
//   node tools/banc-rafale.mjs [--url=http://localhost:5173] [--out=/tmp/rafale-img] [--palier=eleve|moyen|bas] [--vues=nom,nom]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/rafale-img'), seules = arg('vues', '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
export const VUES = {
  avant: [[-9, 3.2, -11], [0, 1.8, -0.5]], arriere: [[8, 3.4, 12], [0, 1.8, 1]], profil: [[-17, 2.2, 0], [0, 2.1, 0]], dessus: [[0, 21, 0.1], [0, 0, 0]], face: [[0, 2, -16], [0, 2, 0]], dos: [[0, 2.2, 16], [0, 2, 0]],
  cockpit: [[-3.2, 3.9, -6], [0, 2.6, -3.6]], tuyeres: [[1.8, 2.4, 10.2], [0, 1.7, 7]], vol: [[-8, 1.5, 13], [0, 3.2, 0], { train: 1, gaz: 1, y: 1.5 }], ventre: [[-7, -1, -8], [0, 4, 0], { train: 1, gaz: 0.5, y: 4 }], repli: [[-6, 0.9, -7], [0, 1.6, 0], { train: 0.5 }],
  // à bord : [œil dans l'avion], [tourner la tête : lacet, tangage]
  bord: [[0, 3.3, -3.42], [0, 0], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 75 }], bordvirage: [[0, 3.3, -3.42], [0, 0], { bord: 1, train: 1, gaz: 1, y: 420, fov: 75, tang: 0.12, roul: 0.7 }],
  // le viseur suit la tête : à gauche, à droite et en l'air dans un virage serré
  regardgauche: [[0, 3.3, -3.42], [0.75, 0.05], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 75 }], regardvirage: [[0, 3.3, -3.42], [-0.35, 0.45], { bord: 1, train: 1, gaz: 1, y: 420, fov: 75, tang: 0.1, roul: -1.15, G: 8.4, tir: 1 }],
  bordbas: [[0, 3.3, -3.42], [0, -0.55], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 75 }], bordgauche: [[0, 3.3, -3.42], [1.1, -0.25], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 75 }],
  // jours entre la cuve et le siège : regards bas et de côté, à grand champ (retour de Polo, 24/12/2026)
  jour0: [[0, 3.3, -3.42], [0.6, -0.7], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour1: [[0, 3.3, -3.42], [1.0, -0.9], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour2: [[0, 3.3, -3.42], [1.5, -0.7], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour3: [[0, 3.3, -3.42], [-0.6, -0.7], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour4: [[0, 3.3, -3.42], [-1.0, -0.9], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour5: [[0, 3.3, -3.42], [-1.5, -0.7], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour6: [[0, 3.3, -3.42], [0, -1.1], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }], jour7: [[0, 3.3, -3.42], [2.2, -0.6], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 98 }],
  // le corps du pilote à la première personne (29/12/2026)
  corps0: [[0, 3.3, -3.42], [0, -0.75], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 82 }], maing: [[0, 3.3, -3.42], [0.45, -0.95], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 34 }], maind: [[0, 3.3, -3.42], [-0.75, -0.95], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 34 }],
  bordarriere: [[0, 3.3, -3.42], [2.5, -0.1], { bord: 1, train: 1, gaz: 0.7, y: 420, fov: 75 }],
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1200, height: 700 } });
page.on('pageerror', (e) => console.log('ERREUR', e.message)); page.on('console', (m) => { if (m.type() !== 'log') console.log(m.text().slice(0, 400)); });
await page.goto(`${arg('url', 'http://localhost:5173')}/banc-rafale.html?palier=${arg('palier', 'moyen')}${arg('query', '')}`, { timeout: 150000 });
await page.waitForFunction(() => window.pret, null, { timeout: 90000 });
for (const [nom, v] of Object.entries(VUES)) {
  if (seules.length && !seules.includes(nom)) continue;
  fs.writeFileSync(`${OUT}/${nom}.jpg`, Buffer.from((await page.evaluate((v) => window.vue(...v), v)).split(',')[1], 'base64'));
  console.log('✔', nom, JSON.stringify(await page.evaluate(() => window.infos())));
}
if (arg('eval', '')) console.log(JSON.stringify(await page.evaluate(fs.readFileSync(arg('eval'), 'utf8'))));
for (const [k, v] of Object.entries(await page.evaluate(() => window.__S ?? {}))) fs.writeFileSync(`${OUT}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64')); await b.close();
