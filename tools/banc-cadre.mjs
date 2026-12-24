// Banc du passage Lyon → route des Alpes SANS écran (cadre monde.html) :
// ouvre le cadre, prend une voiture, entre dans le tunnel de l'Est et suit
// l'échange des deux pages. node tools/banc-cadre.mjs [--out=dossier] [--palier=bas] [--quoi=moto]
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
const page = await browser.newPage({ viewport: { width: 720, height: 405 } });
page.on('pageerror', (e) => console.log('erreur de la page :', e.message));
await page.addInitScript(([p]) => {
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
}, [PALIER]);
// trous d'images (> 250 ms sans image) vus de l'intérieur de chaque monde
await page.addInitScript(() => {
  if (window.top === window) return;
  let t = performance.now(); window.__trous = [];
  const f = () => { const n = performance.now(); if (n - t > 250) window.__trous.push(Math.round(n - t)); t = n; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
let trous = [], phaseT = 'Lyon';
const bilan = (suite) => {
  const tot = trous.reduce((a, b) => a + b, 0);
  console.log(`   [images] ${phaseT} : ${trous.length} trous de plus de 0,25 s, le pire ${Math.max(0, ...trous)} ms, total ${tot} ms`);
  trous = []; phaseT = suite;
};
const t0 = Date.now();
await page.goto(`${URL}/monde.html?debug&meteo=clair&${arg('query', 'noloin&nomatieres')}`);
const jeu = () => page.frames().filter((f) => f !== page.mainFrame());
let A = null;
for (let k = 0; k < 100 && !A; k++) { A = jeu()[0]; await page.waitForTimeout(200); }
await A.fill('input[placeholder="Ton pseudo"]', `Cadre${Date.now() % 1e6}`);
await A.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await A.waitForFunction(() => window.__game?.ctx?.voyage?.depart && window.__game.ctx.worldBound, null, { timeout: 600000 });
console.log('Lyon prêt en', Date.now() - t0, 'ms');
const dep = await A.evaluate(async (moto) => {
  const g = window.__game, d = g.ctx.voyage.depart;
  if (!d.tunnel) return null;
  if (moto) {
    const k = g.ctx.motos.liste.findIndex((v) => v.t === 1), x = d.x - d.ux * 40, z = d.z - d.uz * 40; // (la bleue : la teinte doit suivre)
    g.ctx.motos.prendre(k);
    g.ctx.teleportVehicle(x, g.ctx.terrainHeight(x, z), z);
    g.controls.vehicle.heading = Math.atan2(-d.ux, -d.uz);
    g.state.pointerLocked = true; g.controls.setPedals(1, 0);
    return d;
  }
  const m = await import('/src/world/carModels.js');
  const S = m.carSpec('coupe'), rig = m.takeSharedRig(g.ctx.scene, 'coupe', 0x7a1f4a);
  const x = d.x - d.ux * 40, z = d.z - d.uz * 40, y = g.ctx.terrainHeight(x, z);
  const h = Math.atan2(-d.ux, -d.uz);
  const car = { heading: h, speed: 0, thirdPerson: true, kind: 'coupe', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2 + 0.07, halfW: S.W / 2, eye: m.carEye('coupe'), rig };
  g.ctx.startDrive(car, { position: g.camera.position.clone().set(x, y, z) });
  g.state.pointerLocked = true; g.controls.setPedals(1, 0);
  window.__car = car;
  return d;
}, arg('quoi', '') === 'moto');
if (!dep) { console.log('pas de tunnel de l’Est (arche en repli)'); await browser.close(); process.exit(1); }
const etat = (f) => f.evaluate(() => {
  const g = window.__game; if (!g) return null;
  const p = g.controls.position, v = g.controls.vehicle;
  return { ville: new URLSearchParams(location.search).get('ville'), x: +p.x.toFixed(1), z: +p.z.toFixed(1), v: v ? +(v.speed ?? 0).toFixed(1) : null, conduit: g.state.driving, kind: v?.kind, teinte: (v?.rig?.paint ?? v?.paint)?.toString(16), pilote: !!g.ctx.selfPose };
}).catch(() => null);
let vu = 0, tEch = 0, pauses = [], sansFin = 0;
let dernier = Date.now();
for (let k = 0; k < 3200; k++) {
  await page.waitForTimeout(250);
  const fr = jeu(), n = fr.length;
  const dt = Date.now() - dernier; dernier = Date.now();
  if (dt > 700) pauses.push(dt);
  const visibles = await page.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => [f.src.replace(location.origin, ''), f.style.zIndex]));
  if (k % 16 === 0) console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', JSON.stringify(visibles), JSON.stringify(await etat(fr[0])));
  if (k % 4 === 0) { const tr = await fr[0]?.evaluate(() => (new URLSearchParams(location.search).get('cadre') === 'attente' && window.__game?.ctx && !window.__vu ? null : window.__trous)).catch(() => null); if (tr && tr.length >= trous.length) trous = tr; }
  if (n === 2 && vu === 0) { bilan('tunnel de Lyon, la route se charge'); vu = 1; console.log('→ route en préchargement'); await page.screenshot({ path: path.join(OUT, '1-tunnel-lyon.jpg'), quality: 80, type: 'jpeg' }); }
  if (vu === 1 && n === 1 && /ville=route/.test(visibles[0]?.[0] ?? '')) {
    vu = 2; tEch = Date.now();
    bilan('route'); console.log('→ ÉCHANGÉ : la route est visible');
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
  if (vu === 3 && n === 2) { bilan('tunnel des Chavants, Chamonix se charge'); vu = 4; console.log('→ Chamonix en préchargement'); await page.screenshot({ path: path.join(OUT, '3-chavants.jpg'), quality: 80, type: 'jpeg' }); }
  if (vu === 4 && n === 1 && /ville=chamonix/.test(visibles[0]?.[0] ?? '')) {
    vu = 5; tEch = Date.now();
    bilan('Chamonix'); console.log('→ ÉCHANGÉ : Chamonix est visible');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, '4-tube-chamonix.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])));
    await jeu()[0].evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.controls.setPedals(1, 0); }).catch(() => {});
  }
  if (vu === 5 && Date.now() - tEch > 6000) {
    await page.screenshot({ path: path.join(OUT, '5-sortie-chamonix.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])), 'adresse', page.url());
    // RETOUR : demi-tour, on se renfonce dans le tube de Chamonix
    vu = 6;
    console.log(await jeu()[0].evaluate(() => {
      const g = window.__game, t = g.ctx.tunnelCham, v = g.controls.vehicle;
      g.ctx.teleportVehicle(t.x + t.ux * 40, t.y + 0.1, t.z + t.uz * 40);
      v.heading = Math.atan2(-t.ux, -t.uz); v.vx = t.ux * 25; v.vz = t.uz * 25; v.speed = 25; v.yawRate = 0; v.steer = 0;
      g.state.pointerLocked = true; g.controls.setPedals(1, 0);
      return 'demi-tour dans le tube de Chamonix (long ' + Math.round(t.long) + ' m)';
    }));
  }
  if (vu === 6 && n === 2) { bilan('tube de Chamonix, la route se charge'); vu = 7; console.log('→ route en préchargement (retour)'); }
  if (vu >= 6 && vu <= 7 && k % 8 === 0) console.log('   tours du tube :', JSON.stringify(await jeu()[0].evaluate(() => window.__game?.ctx?.tunnelCham?.retour).catch(() => null)));
  if (vu === 7 && n === 1 && /ville=route/.test(visibles[0]?.[0] ?? '')) {
    vu = 8; tEch = Date.now();
    bilan('route (retour)'); console.log('→ ÉCHANGÉ : la route est visible (retour)');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, '6-retour-route.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])));
    await jeu()[0].evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.controls.setPedals(1, 0); }).catch(() => {});
  }
  if (vu === 8 && Date.now() - tEch > 5000) {
    vu = 9;
    await page.screenshot({ path: path.join(OUT, '7-route-sens-retour.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])));
    // droit au tunnel du Vuache, vers Lyon
    console.log(await jeu()[0].evaluate(() => {
      const g = window.__game, C = g.ctx.course?.data ?? g.ctx.montagne.data.course;
      const i = Math.round(70 / C.step), tx = C.xs[i] - C.xs[i + 1], tz = C.zs[i] - C.zs[i + 1], l = Math.hypot(tx, tz);
      const v = g.controls.vehicle;
      g.ctx.teleportVehicle(C.xs[i], C.ys[i] + 0.1, C.zs[i]);
      v.heading = Math.atan2(-tx / l, -tz / l); v.vx = (tx / l) * 30; v.vz = (tz / l) * 30; v.speed = 30; v.yawRate = 0; v.steer = 0;
      g.state.pointerLocked = true; g.controls.setPedals(1, 0);
      return 'dans le Vuache, vers Lyon';
    }));
  }
  if (vu === 9 && n === 2) { bilan('Vuache, Lyon se charge'); vu = 10; tEch = Date.now(); console.log('→ Lyon en préchargement'); await page.screenshot({ path: path.join(OUT, '8-vuache-amont.jpg'), quality: 80, type: 'jpeg' }); }
  if (vu === 10 && !sansFin && Date.now() - tEch > 3000) {
    // TUBE SANS FIN : placé près du bout, la voiture doit être ramenée en arrière sans s'arrêter
    sansFin = 1;
    const avant = await etat(fr[0]);
    await fr[0].evaluate(() => { const g = window.__game, p = g.controls.position; g.ctx.teleportVehicle(p.x - 3180, p.y, p.z); });
    await page.waitForTimeout(3000);
    const apres = await etat(fr[0]);
    console.log('   tube sans fin : x', avant.x, '→ placé à', avant.x - 3180, '→', apres.x, apres.x > avant.x - 3180 + 600 ? '(ramené en arrière, v ' + apres.v + ')' : '(PAS ramené)');
    await page.screenshot({ path: path.join(OUT, '8b-tube-sans-fin.jpg'), quality: 80, type: 'jpeg' });
  }
  if (vu === 10 && n === 1 && !/ville=/.test(visibles[0]?.[0] ?? '')) {
    vu = 11;
    bilan('Lyon (retour)'); console.log('→ ÉCHANGÉ : Lyon est visible, après', ((Date.now() - tEch) / 1000).toFixed(0), 's de tunnel');
    tEch = Date.now();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, '9-retour-lyon.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])));
    await jeu()[0].evaluate(() => { const g = window.__game; g.state.pointerLocked = true; g.controls.setPedals(1, 0); }).catch(() => {});
  }
  if (vu === 11 && Date.now() - tEch > 12000) {
    await page.screenshot({ path: path.join(OUT, '10-sortie-lyon.jpg'), quality: 80, type: 'jpeg' });
    console.log(JSON.stringify(await etat(jeu()[0])), 'adresse', page.url());
    vu = 12;
    break;
  }
}
console.log('pauses de plus de 0,7 s vues par le banc :', pauses.join(', ') || 'aucune');
await browser.close();
process.exit(vu === 12 ? 0 : 2);
