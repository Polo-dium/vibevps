// Banc des RADIOS (22/12/2026) : le vrai jeu, horloge réelle, son mesuré en
// sortie de chaque poste. Autoradio, changement de station, terrasse, café,
// Le Sucre (quai / toit), voiture d'un PNJ, réglage « musique de la ville ».
//   npm run dev, puis node tools/banc-radios.mjs [--palier=bas] [--out=/tmp/radios]
import fs from 'node:fs';
const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const OUT = arg('out', '/tmp/radios');
fs.mkdirSync(OUT, { recursive: true });
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const TACTILE = process.argv.includes('--tactile');
const ctxNav = await browser.newContext({ viewport: { width: 915, height: 412 }, hasTouch: TACTILE, isMobile: TACTILE });
const page = await ctxNav.newPage();
page.on('pageerror', (e) => console.log('ERREUR PAGE', e.message));
page.on('console', (m) => { if (/introuvable/.test(m.text())) console.log(m.text()); });
await page.addInitScript((p) => {
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
}, arg('palier', 'bas'));
await page.goto(arg('url', 'http://localhost:5173/') + '?debug&nocadre&meteo=clair', { timeout: 120000 });
const pseudo = page.locator('input[placeholder="Ton pseudo"]');
await pseudo.waitFor({ timeout: 60000 });
await pseudo.fill('radio' + (Date.now() % 10000));
await page.getByText('ENTRER DANS LA VILLE').click({ noWaitAfter: true });
await page.waitForFunction(() => window.__game?.ctx.radios && (window.__etapes ?? []).some((e) => e[0] === 'Première image'), null, { timeout: 280000 });
await page.waitForTimeout(4000);
const essai = async (nom, fn, attente = 4500) => {
  await page.evaluate(fn);
  await page.waitForTimeout(attente);
  const r = await page.evaluate(async () => {
    const { ctx } = window.__game, e = ctx.radios.etat;
    const { getAudioGraph } = await import('/src/audio.js');
    const g = getAudioGraph(), a = g.ctx.createAnalyser(); a.fftSize = 8192; g.master.connect(a);
    let s = 0, n = 0; const b = new Float32Array(8192);
    for (let i = 0; i < 6; i++) { await new Promise((ok) => setTimeout(ok, 200)); a.getFloatTimeDomainData(b); for (const v of b) { s += v * v; n++; } }
    g.master.disconnect(a);
    return { ...e, sucre: undefined, efficace: +Math.sqrt(s / n).toFixed(4), hud: document.getElementById('radio-hud').innerText.replace('\n', ' | ') };
  });
  console.log(nom.padEnd(26), JSON.stringify(r));
};
const JOUR = 'globalThis.__forcePhase = 0.25;', NUIT = 'globalThis.__forcePhase = 0.75;';
const S = 'const { ctx, controls, state } = window.__game; const H = (x, z) => ctx.terrainHeight(x, z);';
// une fonction isolée par essai (évaluée en texte)
const f = (corps) => `(() => { ${S} ${corps} })()`;
await essai('rue, jour', f(JOUR));
await essai('terrasse', f(`${JOUR} const e = ctx.radios; const { kept } = ctx.terraces; window.__k = 0;
  const h = (a, b) => { let q = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d); return (q ^ (q >>> 13)) >>> 0; };
  const s = kept.find((o) => h(Math.round(o.x), Math.round(o.z)) % 100 < 55); controls.teleport(s.x + s.nx * 4, H(s.x, s.z) + 0.1, s.z + s.nz * 4);`));
await essai('café (salle)', f(`const c = ctx.cafeSalle; controls.teleport(c.ox, c.y + 0.1, c.oz + 4);`));
await essai('Sucre, quai, jour', f(`${JOUR} const s = ctx.radios.etat.sucre; controls.teleport(s.x - 45, H(s.x - 45, s.z) + 0.1, s.z);`));
await essai('Sucre, quai, nuit', f(NUIT));
await essai('Sucre, toit, nuit', f(`const s = ctx.radios.etat.sucre; controls.teleport(s.x, s.toit + 12, s.z);`));
// voiture d'un PNJ : on se met à côté de celle qui a la radio
await essai('PNJ en voiture', f(`${JOUR} const h = (a, b) => { let q = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d); return (q ^ (q >>> 13)) >>> 0; };
  const r = ctx.pois.find((p) => p.id === 'roi'); controls.teleport(r.x + 130, H(r.x + 130, r.z), r.z);
  setInterval(() => { if (window.__fin) return; const c = ctx.trafficMoving.find((c, i) => c.y > -30 && h(i, 11) % 100 < 48); if (c) controls.teleport(c.x + 5, c.y + 0.1, c.z + 3); }, 400);`), 9000);
await page.evaluate(() => { window.__fin = true; });
// au volant (même voiture « en pièces » que le jeu, comme banc-cadre.mjs)
await page.evaluate(async () => {
  const g = window.__game, M = await import('/src/world/carModels.js');
  const S = M.carSpec('coupe'), p = g.controls.position, r = g.ctx.pois.find((q) => q.id === 'roi');
  const x = r.x + 130, z = r.z, y = g.ctx.terrainHeight(x, z);
  const car = { heading: 0, speed: 0, thirdPerson: true, kind: 'coupe', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2, halfW: S.W / 2, eye: M.carEye('coupe'), rig: M.takeSharedRig(g.ctx.scene, 'coupe', 0xb03030) };
  window.__ancre = { position: g.camera.position.clone().set(x, y, z) }; window.__voiture = car;
  g.ctx.startDrive(car, window.__ancre);
});
await essai('au volant', f(''), 3500);
console.log('invite', await page.evaluate(() => [window.__game.state.driving, window.__game.controls.vehicle?.kind, window.__game.controls.netState?.()?.mus]));
await page.screenshot({ path: `${OUT}/volant.png` });
if (TACTILE) { await page.locator('#tb-autoradio').tap(); await essai('bouton 📻 tactile', f(''), 2500); }
for (let i = 0; i < 2; i++) await essai('station suivante', f(`ctx.radios.suivante();`), 2500);
await page.evaluate(() => window.__game.ctx.radios.suivante());
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/station.png` });
await essai('à pied après', f(`ctx.stopDrive(window.__voiture, window.__ancre);`), 2500);
await essai('enceinte sur radio (B)', f(`state.hasRadio = true; state.boombox = 11; document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));`), 2500);
console.log('enceinte', await page.evaluate(() => [window.__game.state.boombox, window.__game.controls.netState?.()?.mus]));
await browser.close();
