// Banc des gestes d'arme, vrai weapon.js + arms.js (npm run dev d'abord) : tire,
// puis suit le geste image par image → <dossier>/gestes_<arme>.jpg
//   node tools/banc-gestes.mjs [dossier] [pompe,bazooka,baton,marteau,akimbo] [--url=http://localhost:5173]
// RECHARGEMENTS (recharges.js) : `ak!` = à sec, `ak~` = il restait des balles ; une
// planche <dossier>/recharge_<arme>_vide|entame.jpg, images datées
//   node tools/banc-gestes.mjs /tmp/g 'ak!,ak~,pompe!' --images=12 [--ads] [--de=0.8 --a=1.1] [--grand]
// COUTEAUX (jeuCouteau.js) : `karambit%helice` = un tour, `papillon%` = au repos → <dossier>/tour_<arme>_<tour>.jpg
//   --qui=soldat|garde_royal|poilu : les bras (player/mains.js)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const OUT = args[0] ?? '/tmp', URL_JEU = opt('url', 'http://localhost:5173');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 1100, height: 830 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(`${URL_JEU}/src/player/weaponModels.js`);
await page.evaluate(async (qui) => {
  const T = await import('/@id/three');
  const { createWeapon } = await import('/src/player/weapon.js');
  const { createArms } = await import('/src/player/arms.js');
  const { state } = await import('/src/state.js');
  document.body.replaceChildren(); document.body.style.margin = '0';
  const scene = new T.Scene(); scene.background = new T.Color(0x9a8f7c);
  const camera = new T.PerspectiveCamera(75, 1100 / 830, 0.05, 150);
  camera.position.y = 1.62;
  scene.add(camera, new T.HemisphereLight(0xfffaff, 0xa39c89, 2.6));
  { const s = new T.DirectionalLight(0xfff0dc, 2); s.position.set(-1, 2, 1.4); scene.add(s); }
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1100, 830);
  document.body.append(r.domElement);
  state.pointerLocked = true;
  let hasard = 0; // 0 = gag à chaque rechargement (entractes.js)
  const vue = createWeapon(camera, scene, [], { onAmmoChange() {}, onShot() {}, onGagDeath() {}, interludeRandom: () => hasard });
  await (await import('/src/player/mains.js')).porterMains(qui); // (tenue du joueur)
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
  // Rechargement entier en une planche de `n` images datées
  const L0 = 560, H0 = 333; // (le bas de l'écran, là où sont les mains)
  window.recharge = (id, vide, n, ads, de, a, grand) => {
    hasard = 0.5; vue.setAds(false);
    vue.give(id); vue.equip(id); step(60);
    const s = WE[id], dt = 1 / 120, L = L0 * (grand ? 1.65 : 1), H = H0 * (grand ? 1.65 : 1);
    const coups = vide ? s.magSide ?? s.mag : Math.min(3, s.mag - 1);
    for (let i = 0; i < coups; i++) { vue.setTrigger(true); vue.update(0.004, false); vue.setTrigger(false); for (let t = 0; t < s.fire + 0.02 && !(vide && i === coups - 1); t += dt) vue.update(dt, false); }
    if (ads) { vue.setAds(true); if (!vide) step(40); }
    if (!vide) { step(40); vue.reload(); }
    const images = [];
    let t = 0;
    const total = a ?? s.reload;
    for (let i = 0; i < n; i++) {
      const w = (de ?? 0) + (total - (de ?? 0)) * (i / (n - 1));
      while (t < w) { vue.update(dt, false); arms.update(dt, 'weapon', false, vue.holder); t += dt; }
      vue.update(0.0001, false); arms.update(0.0001, 'weapon', false, vue.holder);
      r.render(scene, camera);
      const im = document.createElement('canvas'); im.width = L; im.height = H;
      const g = im.getContext('2d'); g.drawImage(r.domElement, 88, 280, 924, 550, 0, 0, L, H);
      g.fillStyle = '#000a'; g.fillRect(0, 0, 76, 24); g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText(w.toFixed(2) + ' s', 8, 17);
      images.push(im);
    }
    const col = grand ? 2 : 4, c = document.createElement('canvas'); c.width = L * col; c.height = H * Math.ceil(n / col);
    images.forEach((im, i) => c.getContext('2d').drawImage(im, (i % col) * L, Math.floor(i / col) * H));
    vue.setTrigger(false); vue.setAds(false); step(200); hasard = 0;
    return c.toDataURL('image/jpeg', 0.85);
  };
  window.tour = (id, nom, n, grand, plein) => {
    vue.give(id); vue.equip(id); globalThis.__jeu = null; step(90);
    const L = L0 * (grand ? 1.65 : 1), H = H0 * (grand ? 1.65 : 1), col = grand ? 2 : 4, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = L * col; c.height = H * Math.ceil(n / col);
    for (let i = 0; i < n; i++) {
      const u = nom ? (i + 0.5) / n : 0; if (nom) globalThis.__jeu = [nom, u]; step(nom && !i ? 60 : 1);
      if (plein) g.drawImage(r.domElement, 0, 0, 1100, 830, (i % col) * L, Math.floor(i / col) * H, L, H); else g.drawImage(r.domElement, 350, 300, 750, 446, (i % col) * L, Math.floor(i / col) * H, L, H);
      g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText(u.toFixed(2), (i % col) * L + 8, Math.floor(i / col) * H + 17);
    }
    globalThis.__jeu = null; return c.toDataURL('image/jpeg', 0.86);
  };
  const WE = (await import('/src/player/weapon.js')).WEAPONS;
  { const { RoomEnvironment } = await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js').catch(() => ({})); if (RoomEnvironment) scene.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.7; }
  vue.update(0.016, false); await new Promise((f) => setTimeout(f, 4500)); // (l'AK en fichier remplace l'arme modelée, armesGlb.js)
}, opt('qui', 'soldat'));
const SUITES = {
  pompe: [[0.19, 0.28, 0.37, 0.5], 1],
  bazooka: [[0.03, 0.5, 0.75, 1.0, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7], 1],
  repos: [[0], 0], akimbo: [[0.02, 0.4], 1], baton: [[0.02], 1], marteau: [[0.02], 1],
};
for (const id of (args[1] ?? 'pompe,bazooka,akimbo').split(',')) {
  if (id.includes('%')) {
    const [arme, nom] = id.split('%'), u = await page.evaluate((a) => window.tour(...a), [arme, nom, Number(opt('images', nom ? 12 : 1)), process.argv.includes('--grand'), process.argv.includes('--plein')]);
    fs.writeFileSync(`${OUT}/tour_${arme}_${nom || 'repos'}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log(id); continue;
  }
  if (/[!~]$/.test(id)) {
    const vide = id.endsWith('!'), arme = id.slice(0, -1), nb = (v) => (v == null ? null : Number(v));
    const u = await page.evaluate((a) => window.recharge(...a), [arme, vide, Number(opt('images', 12)), process.argv.includes('--ads'), nb(opt('de')), nb(opt('a')), process.argv.includes('--grand')]);
    fs.writeFileSync(`${OUT}/recharge_${arme}_${vide ? 'vide' : 'entame'}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
    console.log(id, 'planche');
    continue;
  }
  const [inst, n] = SUITES[id] ?? SUITES.repos; // (sans suite : l'arme au repos)
  const { imgs, notes } = await page.evaluate(([a, b, c]) => window.suite(a, b, c), [id.replace('*', ''), inst, n]);
  console.log(id, notes.join(' '));
  imgs.forEach((u, i) => fs.writeFileSync(`${OUT}/geste_${id.replace('*', '_vide')}_${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
}
await b.close();
