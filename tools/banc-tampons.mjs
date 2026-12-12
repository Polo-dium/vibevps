// Carte locale et npm run dev comme pour banc-photos.mjs. Playwright local.
// node tools/banc-tampons.mjs (CHROME_BIN facultatif)
// Estimation des seuls tampons de sommets et d'indices demandés par Three.
// Ni les textures ni la mémoire réelle du pilote ne sont mesurées.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.on('pageerror', (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type()) || /Tuiles|OSM/.test(m.text()))
      console.log(m.text().slice(0, 200));
  });
  await p.addInitScript(() => {
    Object.assign(localStorage, {
      lyon_quality: 'moyen',
      lyon_quality_manual: '1',
      lyon_lang: 'fr',
      lyon_tuto_done: '1',
    });
    globalThis.__forcePhase = 0.19;
    const proto = WebGL2RenderingContext.prototype,
      bytes = new Map(),
      bound = new Map();
    for (const name of ['bindBuffer', 'bufferData', 'deleteBuffer']) {
      const orig = proto[name];
      proto[name] = function (t, d) {
        if (name === 'bindBuffer') bound.set(t, d);
        if (name === 'bufferData' && (t === this.ARRAY_BUFFER || t === this.ELEMENT_ARRAY_BUFFER))
          bytes.set(bound.get(t), typeof d === 'number' ? d : d.byteLength);
        if (name === 'deleteBuffer') bytes.delete(t);
        return orig.apply(this, arguments);
      };
    }
    window.mib = () => Math.round([...bytes.values()].reduce((s, n) => s + n, 0) / 104857.6) / 10;
  });
  await p.goto('http://localhost:5173/?debug&meteo=clair');
  await p.fill('input[placeholder="Ton pseudo"]', 'TestGPU' + (Date.now() % 10000));
  await p.click('#name-go', { timeout: 120000 });
  await p.waitForFunction(() => window.__game?.hifi, null, { timeout: 300000 });
  assert.ok(await p.evaluate(() => window.__game.ctx.worldBound), 'Carte OSM absente');
  await p.evaluate(() => {
    let g = window.__game;
    g.state.tournage = true;
    g.controls.teleport(-158, 0.05, 90, -2);
    g.controls.setLook(-2, 0.03);
  });
  let prev = 'moyen';
  for (const level of ['moyen', 'eleve', 'bas', 'moyen', 'eleve', 'moyen']) {
    const metrics = await p.evaluate(async (level) => {
      const g = window.__game,
        r = g.renderer;
      const before = mib();
      g.quality.set(level);
      const switched = mib();
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      const orig = r.renderBufferDirect;
      let batches = 0;
      r.renderBufferDirect = function (c, s, geo, m, o) {
        if (o.isBatchedMesh) batches++;
        return orig.apply(this, arguments);
      };
      r.info.autoReset = false;
      r.info.reset();
      r.shadowMap.needsUpdate = true;
      g.post.render();
      r.info.autoReset = true;
      r.renderBufferDirect = orig;
      const { calls, triangles } = r.info.render;
      return {
        level,
        before,
        switched,
        after: mib(),
        batches,
        calls,
        triangles,
        error: r.getContext().getError(),
      };
    }, level);
    console.log(metrics);
    assert.equal(metrics.error, 0);
    assert.equal(metrics.batches > 0, level === 'moyen', 'Vérifier WEBGL_multi_draw et le palier');
    if ((prev === 'moyen') !== (level === 'moyen'))
      assert.ok(metrics.switched < metrics.before, 'Aucun tampon libéré au changement de mode');
    prev = level;
  }
} finally {
  await b.close();
}
