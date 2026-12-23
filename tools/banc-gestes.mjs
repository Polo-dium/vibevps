// Banc des gestes d'arme, vrai weapon.js + arms.js (npm run dev d'abord) : tire,
// puis suit le geste image par image → <dossier>/gestes_<arme>.jpg
//   node tools/banc-gestes.mjs [dossier] [pompe,bazooka,baton,marteau,akimbo]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const OUT = process.argv[2] ?? '/tmp';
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
  window.vue = vue;
  window.suite = (id, instants, tirs = 1) => { // images aux instants (s) après le DERNIER tir
    vue.give(id); vue.equip(id); step(90);
    const s = WE[id], dt = 1 / 60, imgs = [], notes = [];
    for (let i = 0; i < tirs; i++) { vue.setTrigger(true); step(1, 0.004); vue.setTrigger(false); if (i < tirs - 1) step(Math.ceil((s.fire + 0.03) * 60)); }
    let t = 0, avant = null, saut = 0;
    const v = new T.Vector3();
    if (!tirs) step(30);
    for (const w of instants) {
      while (t < w) {
        vue.update(dt, false); arms.update(dt, 'weapon', false, vue.holder); t += dt;
        const m = vue.holder.children.find((c) => c.visible && c.userData.pompe)?.userData.pompe;
        if (m && Math.abs(m.position.z) > 0.07 && !notes.includes('pompe en arrière')) notes.push('pompe en arrière', t.toFixed(2));
      }
      r.render(scene, camera); imgs.push(r.domElement.toDataURL('image/jpeg', 0.85));
    }
    return { imgs, notes };
  };
  const WE = (await import('/src/player/weapon.js')).WEAPONS;
});
const SUITES = {
  pompe: [[0.19, 0.28, 0.37, 0.5], 1], 'pompe*': [[0.3, 1.2, 2.1, 2.5], 6],
  bazooka: [[0.03, 0.5, 0.75, 1.0, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7], 1],
  repos: [[0], 0], akimbo: [[0.02, 0.4], 1], baton: [[0.02], 1], marteau: [[0.02], 1],
};
for (const id of (process.argv[3] ?? 'pompe,pompe*,bazooka,akimbo').split(',')) {
  const [inst, n] = SUITES[id] ?? SUITES.repos; // (sans suite : l'arme au repos)
  const { imgs, notes } = await page.evaluate(([a, b, c]) => window.suite(a, b, c), [id.replace('*', ''), inst, n]);
  console.log(id, notes.join(' '));
  imgs.forEach((u, i) => fs.writeFileSync(`${OUT}/geste_${id.replace('*', '_vide')}_${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
}
await b.close();
