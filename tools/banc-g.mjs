#!/usr/bin/env node
// BANC DU RAFALE EN VOL : décolle le joueur à 420 m, tire sur le manche au pilote
// automatique, relève charge, conscience, respirations et sons, photographie la page
// entière (voile compris) au calme, en virage gris, au noir, au réveil et tête tournée.
//   node tools/banc-g.mjs [--url=…] [--palier=bas] [--out=/tmp/banc-g] [--court] [--sanssons]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/banc-g');
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); }
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1106, height: 700 } });
page.on('pageerror', (e) => console.log('erreur :', e.message));
page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) console.log('console :', m.text().slice(0, 400)); });
await page.addInitScript(([p]) => {
  const t0 = Math.floor(Date.now() / 600000) * 600000 + 0.3 * 600000; let dec = 0;
  Date.now = () => t0 + dec;
  for (const [k, v] of [['lyon_quality', p], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1']]) localStorage.setItem(k, v);
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => {
    if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
    performance.now = () => time;
    window.bancStep = (ms = 33) => { dec += ms; cb(time += ms); };
    return 0;
  };
}, [arg('palier', 'bas')]);
await page.goto(`${arg('url', 'http://localhost:5173')}/?debug&meteo=clair&noloin&nomatieres`);
await page.fill('input[placeholder="Ton pseudo"]', `G${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.bancStep && window.__game?.ctx?.gts, null, { timeout: 600000 });
await page.waitForTimeout(3000);
const J = (x) => console.log(JSON.stringify(x));
J(await page.evaluate(async () => {
  const g = window.__game, ctx = g.ctx, rendu = g.post.render, W = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__tout = (on) => { g.post.render = on ? rendu : () => {}; };
  window.__tout(false); g.state.pointerLocked = true; ctx.hasInventoryItem = () => true;
  const it = ctx.interactables.find((i) => /Rafale/.test(i.label ?? '')); let jet = null; ctx.scene.traverse((o) => { if (o.userData.setInterieur && o.userData.animer) jet ??= o; });
  g.controls.teleport(it.x - 6, ctx.terrainHeight(it.x - 6, it.z) + 0.1, it.z, 0); for (let i = 0; i < 5; i++) bancStep();
  it.action(); bancStep(); const v = window.__v = g.controls.vehicle; if (!v?.jet) return 'pas monté';
  await jet.userData.charger(); await jet.userData.chargerBord(); v.thirdPerson = false;
  // respirations et sons lancés
  const { audio } = await import('/src/audio.js'); window.__audio = audio; window.__souffles = []; const m = audio.masque.bind(audio); audio.masque = (e) => { window.__souffles.push([+(performance.now() / 1000).toFixed(2), e.quoi, +e.force.toFixed(2)]); m(e); };
  await W(2500);
  g.controls.position.y += 420; v.speed = 215; v.throttle = 1;
  window.__vole = (s, cmd = [0, 0, 0, 0]) => { const l = []; g.controls.setTouchPlane(...cmd); const n = Math.round(s / 0.033); for (let i = 0; i < n; i++) { bancStep(33); if (g.controls.position.y < 250) g.controls.position.y += 200; if (i % 10 === 0) l.push([+(i * 0.033).toFixed(1), +v.pilote.G.toFixed(1), +v.pilote.sang.toFixed(2), +v.pilote.evanoui.toFixed(1)]); if (window.__stop?.(v.pilote)) { l.push('stop'); break; } } g.controls.setTouchPlane(0, 0, 0, 0); return l; };
  window.__vole(2);
  return ['en vol', Math.round(v.speed * 3.6), v.pilote.G];
}));
const photo = async (nom) => { await page.evaluate(async () => { window.__tout(true); for (let i = 0; i < 3; i++) { bancStep(1); await new Promise((r) => setTimeout(r, 60)); } window.__tout(false); }); await page.screenshot({ path: path.join(OUT, `${nom}.jpg`), quality: 86, type: 'jpeg' }); console.log('✔', nom); };
await photo('calme');
await page.evaluate(() => { __game.controls.addLook(-420, -120); __vole(0.3); }); await photo('tete'); await page.evaluate(() => { __game.controls.addLook(420, 120); __vole(0.2); });
if (process.argv.includes('--court')) { await b.close(); process.exit(0); }
// virage : 70° de roulis puis manche au ventre
await page.evaluate(() => { window.__souffles.length = 0; __vole(0.75, [0, 0, 0, 1]); __vole(0.4); });
await page.evaluate(() => { window.__stop = (p) => p.sang < 0.5; window.__l1 = __vole(8, [0, 0, 1, 0]); }); J(await page.evaluate(() => window.__l1)); await photo('gris');
await page.evaluate(() => { window.__stop = (p) => p.sang < 0.16; __vole(8, [0, 0, 1, 0]); }); await photo('tunnel');
await page.evaluate(() => { window.__stop = (p) => p.evanoui > 0 && p.evanoui < 1.5; window.__l2 = __vole(8, [0, 0, 1, 0]); }); J(await page.evaluate(() => window.__l2)); await photo('noir');
await page.evaluate(() => { window.__stop = (p) => !p.evanoui && p.sang > 0.45; window.__l3 = __vole(8); }); J(await page.evaluate(() => window.__l3)); await photo('reveil');
await page.evaluate(() => { window.__stop = null; __vole(6); }); await photo('apres');
J(['respirations', await page.evaluate(() => window.__souffles)]);
await page.evaluate(() => { __vole(2.2, [0, 0, -1, 0]); }); await photo('rouge');
// sons : niveau de sortie, à bord puis dehors, ralenti puis postcombustion
J(!process.argv.includes('--sanssons') && ['sons', await page.evaluate(async () => {
  const v = window.__v, A = window.__audio, { getAudioGraph } = await import('/src/audio.js'), G = getAudioGraph(), an = G.ctx.createAnalyser(); an.fftSize = 32768; G.master.connect(an);
  const W = (ms) => new Promise((r) => setTimeout(r, ms)), res = { etat: G.ctx.state, boucles: Object.keys(A._engine?.jet ?? {}) }, buf = new Float32Array(an.fftSize), fr = new Float32Array(an.frequencyBinCount);
  A.masque = () => {}; // (le moteur seul)
  for (const [nom, bord, gaz, k] of [['bord ralenti', 1, 0, 0], ['bord croisière', 1, 0.6, 0.6], ['bord PC', 1, 1, 1], ['dehors ralenti', 0, 0, 0], ['dehors PC', 0, 1, 1], ['bord, évanoui', 1, 1, 1, 0]]) {
    for (let i = 0; i < 110; i++) { A.engineCabine(!!bord, nom.includes('évanoui') ? 0 : 1); A.engineUpdate(k, gaz); await W(33); }
    an.getFloatTimeDomainData(buf); an.getFloatFrequencyData(fr); let s = 0, c = 0, p = 0, m = 0; for (const x of buf) { s += x * x; m = Math.max(m, Math.abs(x)); } fr.forEach((d, i) => { const e = 10 ** (d / 10); c += e * i * G.ctx.sampleRate / an.fftSize; p += e; });
    res[nom] = `${(20 * Math.log10(Math.sqrt(s / buf.length))).toFixed(1)} dB, crête ${m.toFixed(2)}, centre ${Math.round(c / p)} Hz`;
  }
  return res;
})]);
J(['descendu', await page.evaluate(() => { __game.controls.vehicle.thirdPerson = true; bancStep(); const i = __game.ctx.interactables.find((x) => /Sauter/.test(x.label ?? '')); i.action(); for (let k = 0; k < 6; k++) bancStep(); return [__game.controls.vehicle, document.querySelector('#voile-g')?.style.display, __game.ctx.armsHold]; })]);
await b.close();
