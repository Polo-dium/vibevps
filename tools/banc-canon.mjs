// Banc de la coupure « regarder dans le canon » (npm run dev d'abord) : captures /tmp/jam_<arme>_<t>.png
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 900, height: 506 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://localhost:5173/src/player/weaponModels.js');
await page.evaluate(async () => {
  const T = await import('/@id/three');
  const { createWeapon } = await import('/src/player/weapon.js');
  const { createArms } = await import('/src/player/arms.js');
  const { state } = await import('/src/state.js');
  await import('/src/ui/entractes.css');
  document.body.replaceChildren(); document.body.style.margin = '0';
  const scene = new T.Scene(); scene.background = new T.Color(0x87a9bd);
  const camera = new T.PerspectiveCamera(70, 900 / 506, 0.05, 150);
  scene.add(camera, new T.HemisphereLight(0xfffaff, 0xa39c89, 2.6));
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(900, 506);
  document.body.append(r.domElement);
  state.pointerLocked = true;
  const vue = createWeapon(camera, scene, [], { onAmmoChange() {}, onShot() {}, onGagDeath() {}, interludeRandom: () => 0 });
  const arms = createArms(camera);
  const step = (n) => { for (let i = 0; i < n; i++) { vue.update(1 / 60, false); arms.update(1 / 60, 'weapon', false, vue.holder); } r.render(scene, camera); };
  window.go = (id, frac) => {
    vue.give(id); vue.equip(id); step(60);
    vue.setTrigger(true); step(1); vue.setTrigger(false);
    vue.reload();
    const tot = Math.round(60 * (vue.spec.roundReload || vue.spec.reload * 0.8));
    step(Math.round(tot * frac));
  };
  window.step = step;
});
for (const id of ['ak', 'pompe']) {
  await page.evaluate((id) => { globalThis.__jamCutT = null; window.go(id, 1.2); window.step(200); }, id);
  await page.locator('.panne button').first().click();
  for (const t of [0.35, 0.85, 1.4, 1.8, 1.9]) {
    await page.evaluate((t) => { globalThis.__jamCutT = t; window.step(2); }, t);
    await page.screenshot({ path: `/tmp/jam_${id}_${t}.png` });
  }
  await page.evaluate(() => { globalThis.__jamCutT = 3; window.step(2); globalThis.__jamCutT = null; window.step(30); });
}
await b.close();
