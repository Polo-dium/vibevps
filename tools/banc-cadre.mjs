// Banc du passage Lyon → route des Alpes SANS écran (cadre monde.html) :
// ouvre le cadre, prend une voiture, entre dans le tunnel de l'Est et suit
// l'échange des deux pages. node tools/banc-cadre.mjs [--out=dossier] [--palier=bas]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const OUT = arg('out', '/tmp/banc-cadre'), PALIER = arg('palier', 'bas'), URL = arg('url', 'http://localhost:5173');
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* global */ }
  return import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
}
const { chromium } = await loadPlaywright();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('erreur de la page :', e.message));
await page.addInitScript(([p]) => {
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
}, [PALIER]);
const t0 = Date.now();
await page.goto(`${URL}/monde.html?debug&meteo=clair`);
const jeu = () => page.frames().filter((f) => f !== page.mainFrame());
let A = null;
for (let k = 0; k < 100 && !A; k++) { A = jeu()[0]; await page.waitForTimeout(200); }
await A.fill('input[placeholder="Ton pseudo"]', `Cadre${Date.now() % 1e6}`);
await A.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await A.waitForFunction(() => window.__game?.ctx?.voyage?.depart && window.__game.ctx.worldBound, null, { timeout: 600000 });
console.log('Lyon prêt en', Date.now() - t0, 'ms');
const dep = await A.evaluate(async () => {
  const g = window.__game, d = g.ctx.voyage.depart;
  if (!d.tunnel) return null;
  const m = await import('/src/world/carModels.js');
  const S = m.carSpec('coupe'), rig = m.takeSharedRig(g.ctx.scene, 'coupe', 0x7a1f4a);
  const x = d.x - d.ux * 40, z = d.z - d.uz * 40, y = g.ctx.terrainHeight(x, z);
  const h = Math.atan2(-d.ux, -d.uz);
  const car = { heading: h, speed: 0, thirdPerson: true, kind: 'coupe', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2 + 0.07, halfW: S.W / 2, eye: m.carEye('coupe'), rig };
  g.ctx.startDrive(car, { position: g.camera.position.clone().set(x, y, z) });
  g.state.pointerLocked = true; g.controls.setPedals(1, 0);
  window.__car = car;
  return d;
});
if (!dep) { console.log('pas de tunnel de l’Est (arche en repli)'); await browser.close(); process.exit(1); }
const etat = (f) => f.evaluate(() => {
  const g = window.__game; if (!g) return null;
  const p = g.controls.position, v = g.controls.vehicle;
  return { ville: new URLSearchParams(location.search).get('ville'), x: +p.x.toFixed(1), z: +p.z.toFixed(1), v: v ? +(v.speed ?? 0).toFixed(1) : null, conduit: g.state.driving };
}).catch(() => null);
let vu = 0, tEch = 0, pauses = [];
let dernier = Date.now();
for (let k = 0; k < 700; k++) {
  await page.waitForTimeout(250);
  const fr = jeu(), n = fr.length;
  const dt = Date.now() - dernier; dernier = Date.now();
  if (dt > 700) pauses.push(dt);
  const visibles = await page.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => [f.src.replace(location.origin, ''), f.style.zIndex]));
  if (k % 16 === 0) console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', JSON.stringify(visibles), JSON.stringify(await etat(fr[0])));
  if (n === 2 && vu === 0) { vu = 1; console.log('→ route en préchargement'); await page.screenshot({ path: path.join(OUT, '1-tunnel-lyon.jpg'), quality: 80, type: 'jpeg' }); }
  if (vu === 1 && n === 1 && /ville=route/.test(visibles[0]?.[0] ?? '')) {
    vu = 2; tEch = Date.now();
    console.log('→ ÉCHANGÉ : la route est visible');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, '2-apres-echange.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])));
  }
  if (vu === 2 && Date.now() - tEch > 4000) {
    // 2e étape : droit au tunnel des Chavants, au bout de la route
    vu = 3;
    console.log(await jeu()[0].evaluate(() => {
      const g = window.__game, C = g.ctx.course?.data ?? g.ctx.montagne.data.course, t = C.tunnels.at(-1);
      const i = Math.round((t.s0 + 30) / C.step), tx = C.xs[i + 1] - C.xs[i], tz = C.zs[i + 1] - C.zs[i], l = Math.hypot(tx, tz);
      const v = g.controls.vehicle;
      g.ctx.teleportVehicle(C.xs[i], C.ys[i] + 0.1, C.zs[i]);
      v.heading = Math.atan2(-tx / l, -tz / l); v.vx = (tx / l) * 30; v.vz = (tz / l) * 30; v.speed = 30;
      g.state.pointerLocked = true; g.controls.setPedals(1, 0);
      return 'au tunnel ' + t.nom + ' (s ' + Math.round(t.s0) + ' → ' + Math.round(t.s1) + ')';
    }));
  }
  if (vu === 3 && n === 2) { vu = 4; console.log('→ Chamonix en préchargement'); await page.screenshot({ path: path.join(OUT, '3-chavants.jpg'), quality: 80, type: 'jpeg' }); }
  if (vu === 4 && n === 1 && /ville=chamonix/.test(visibles[0]?.[0] ?? '')) {
    vu = 5; tEch = Date.now();
    console.log('→ ÉCHANGÉ : Chamonix est visible');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, '4-tube-chamonix.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])));
    await jeu()[0].evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.controls.setPedals(1, 0); }).catch(() => {});
  }
  if (vu === 5 && Date.now() - tEch > 14000) {
    await page.screenshot({ path: path.join(OUT, '5-sortie-chamonix.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])), JSON.stringify(await jeu()[0].evaluate(() => { const t = window.__game.ctx.tunnelCham; return t && { x: t.x, z: t.z, long: t.long, couvert: t.couvert }; })), 'adresse', page.url());
    vu = 6;
    break;
  }
}
console.log('pauses de plus de 0,7 s vues par le banc :', pauses.join(', ') || 'aucune');
await browser.close();
process.exit(vu === 6 ? 0 : 2);
