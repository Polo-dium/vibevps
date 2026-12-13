// Avec Vite lancé sur le client et Playwright installé, exécuter
// node tools/sonde-reflets.mjs. CHROME_BIN permet de choisir Chromium.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const navigateur = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await navigateur.newPage();
  const erreurs = [];
  page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
  // Un module non HTML comme point d'entrée évite de démarrer la ville.
  await page.goto((process.env.VITE_URL ?? 'http://localhost:5173') + '/src/render/reflets.js');
  const mesures = await page.evaluate(async () => {
    const THREE = await import('/@id/three');
    const { riverWaterMaterial, setShoreMap } = await import('/src/render/water.js');
    const { installerReflets, ajouterFeu } = await import('/src/render/reflets.js');
    const { buildStoneBridge } = await import('/src/world/bridge.js');
    const { enhanceScene } = await import('/src/render/enhance.js');
    const { detail } = await import('/src/render/detail.js');
    detail.level = 'eleve';
    const rendu = new THREE.WebGLRenderer();
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 2, 0.1, 1000);
    const ctx = { detail: 'eleve', waterMask: { isWater: () => true }, env: {}, pois: [], updatables: [], scene };
    const cible = new THREE.WebGLRenderTarget(256, 128, { type: THREE.FloatType });
    const eau = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    eau.needsUpdate = true;
    setShoreMap(eau, 500);
    const mat = riverWaterMaterial();
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), mat);
    plan.rotation.x = -Math.PI / 2;
    plan.position.y = -1.6;
    scene.add(plan);
    const lampes = buildStoneBridge(ctx, {
      cx0: 0, cz0: -50, yaw: 0, len: 124, over: 8, deckY: 4, bedY: -5, waterY: -1.6, hump: 1,
    });
    ajouterFeu(ctx, 0, 3, 0, 2, 1, 1, 1);
    installerReflets(ctx, lampes, -1.6, mat.userData.reflets);
    enhanceScene(scene, 4);
    rendu.setRenderTarget(cible);
    const pixels = new Float32Array(256 * 128 * 4);
    function image(night, storm = 0, vent = 0, x = 0) {
      camera.position.set(x, 5, 0);
      camera.lookAt(x, 0, -30);
      Object.assign(ctx.env, { night, storm, vent });
      mat.userData.tick(0, night);
      for (const f of ctx.updatables) f(0);
      rendu.render(scene, camera);
      rendu.readRenderTargetPixels(cible, 0, 0, 256, 128, pixels);
      if (!pixels.every(Number.isFinite)) throw Error('Valeur HDR non finie');
      const { calls, triangles } = rendu.info.render;
      return { calls, triangles, rouge: pixels.reduce((s, v, i) => i % 4 === 0 ? s + v : s, 0) };
    }
    const jour = image(0), calme = image(1);
    const reference = pixels.slice();
    const pluie = image(1, 1), vent = image(1, 0, 1);
    image(1, 0, 0, 2);
    image(1);
    if (!pixels.every((v, i) => v === reference[i])) throw Error('Pose non reproductible à temps fixe');
    return { jour, calme, pluie, vent };
  });
  assert.deepEqual(erreurs, []);
  const { jour, calme, pluie, vent } = mesures;
  assert.equal(calme.calls - jour.calls, 1);
  assert.ok(calme.rouge > pluie.rouge && calme.rouge > vent.rouge);
  console.table(mesures);
} finally {
  await navigateur.close();
}
