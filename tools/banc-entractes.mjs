// Vite lancé sur le client. Le banc reste hors ligne, sans partie réseau.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 506 } });
  await page.goto((process.env.VITE_URL ?? 'http://localhost:5173') + '/src/player/weaponModels.js');
  await page.evaluate(async () => {
    const T = await import('/@id/three');
    const { createWeapon, WEAPONS } = await import('/src/player/weapon.js');
    const { createArms } = await import('/src/player/arms.js');
    const { state } = await import('/src/state.js');
    const { gags } = await import('/src/player/entractes.js');
    await import('/src/ui/entractes.css');
    document.body.replaceChildren();
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(70, 900/506, 0.1, 150);
    scene.add(camera, new T.HemisphereLight(0xfffaff, 0xa39c89, 2.6));
    scene.background = new T.Color(0x87a9bd);
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(900, 506);
    document.body.style.margin = '0';
    document.body.append(renderer.domElement);
    state.overlayOpen = false;
    state.pointerLocked = true;
    let deaths = 0, shots = 0;
    const vue = createWeapon(camera, new T.Scene(), [], {
      onAmmoChange() {}, onShot() { shots++; }, onGagDeath() { deaths++; },
      interludeRandom: () => 0,
    });
    const { magHand } = await import('/src/player/reloadPath.js');
    const beforeArms = camera.children.length;
    const arms = createArms(camera);
    const [right, left] = camera.children.slice(beforeArms);
    function contact(arm, target) {
      const fist = new T.Vector3(0, 0, -0.35).applyMatrix4(arm.matrix);
      if (fist.distanceTo(new T.Vector3(...target)) > 1e-6) throw Error('Contact perdu');
    }
    function frames(n) {
      for (let i = 0; i < n; i++) {
        vue.update(1 / 60, false);
        arms.update(1 / 60, 'weapon', false, vue.holder);
        vue.holder.updateMatrixWorld(true);
        const { reload, grips, magPath } = vue.holder.userData;
        if (reload >= 0) {
          contact(right, grips?.r?.pos ?? [0.025, -0.06, -0.06]);
          if (magPath) contact(left, magHand(grips?.l?.pos ?? [-0.02, -0.02, -0.38], magPath, reload, []));
        }
        vue.holder.traverse(o => {
          if (!o.matrixWorld.elements.every(Number.isFinite)) throw Error('Pose invalide');
        });
      }
    }
    const ids = Object.keys(WEAPONS).filter(id => !WEAPONS[id].melee);
    if (ids.length !== Object.keys(gags).length) throw Error('Catalogue incomplet');
    window.preview = id => {
      vue.give(id); vue.equip(id); frames(60);
      vue.setTrigger(true); frames(1); vue.setTrigger(false);
      vue.reload();
      frames(Math.round(30 * (vue.spec.roundReload || vue.spec.reload * (vue.ammo ? 0.8 : 1))));
      if (document.querySelector('.bonus span')?.textContent !== gags[id][0]) throw Error(id);
      renderer.render(scene, camera);
    };
    window.check = (n, expected) => {
      const before = shots;
      frames(210);
      if (document.querySelectorAll('.panne button').length !== n) throw Error('Boutons');
      vue.setTrigger(true); frames(4); vue.setTrigger(false);
      if (before !== shots || deaths !== expected) throw Error('État incohérent');
    };
    window.resume = () => {
      frames(60);
      if (deaths !== 1 || document.querySelector('.entracte')) throw Error('Fin du gag');
    };
    for (const id of ids) {
      window.preview(id);
      vue.cancelReload();
    }
    window.preview('m4');
  });
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  await page.evaluate(() => window.check(1, 0));
  await page.locator('.panne button').click();
  await page.evaluate(() => { window.resume(); window.preview('m16'); window.check(2, 1); });
  await page.keyboard.press('2');
  await page.evaluate(() => window.resume());
  console.log('12 animations, blocage, clic, clavier et retour en jeu validés.');
} finally {
  await browser.close();
}
