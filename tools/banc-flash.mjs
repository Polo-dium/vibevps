// Banc de l'éclair de bouche (npm run dev d'abord) : node tools/banc-flash.mjs [dossier] [armes]
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const OUT = process.argv[2] ?? '/tmp', ARMES = (process.argv[3] ?? 'ak,m4,pompe,mp5').split(',');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 1100, height: 830 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://localhost:5173/src/player/weaponModels.js');
await page.evaluate(async () => {
  const T = await import('/@id/three');
  const { createWeapon } = await import('/src/player/weapon.js');
  const { createArms } = await import('/src/player/arms.js');
  const { state } = await import('/src/state.js');
  document.body.replaceChildren(); document.body.style.margin = '0';
  const scene = new T.Scene(); scene.background = new T.Color(0x9a8f7c);
  const camera = new T.PerspectiveCamera(75, 1100 / 830, 0.05, 150);
  scene.add(camera, new T.HemisphereLight(0xfffaff, 0xa39c89, 2.6));
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1100, 830);
  document.body.append(r.domElement);
  state.pointerLocked = true;
  const vue = createWeapon(camera, scene, [], { onAmmoChange() {}, onShot() {}, onGagDeath() {}, interludeRandom: () => 0 });
  const arms = createArms(camera);
  const step = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { vue.update(dt, false); arms.update(dt, 'weapon', false, vue.holder); } r.render(scene, camera); };
  window.tir = (id, ads) => {
    vue.give(id); vue.equip(id); vue.setAds?.(ads); step(90);
    vue.setTrigger(true); step(1, 0.004); vue.setTrigger(false); // l'image du coup
  };
});
for (const id of ARMES) for (const ads of [false, true]) {
  await page.evaluate(([id, ads]) => window.tir(id, ads), [id, ads]);
  await page.screenshot({ path: `${OUT}/flash_${id}${ads ? '_epaule' : ''}.png` });
}
await b.close();
