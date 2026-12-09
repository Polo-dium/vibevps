// Banc de l'arène sous la pluie (ticket #16).
//   node bench.mjs parcours <étiquette>   → 30 s du même parcours, temps de trame
//   node bench.mjs profil <étiquette>     → vue fixe, coût de chaque poste
//   node bench.mjs capture <étiquette>    → capture du point de vue de référence
import fs from 'node:fs';
import { launch, openGame, enterArena, W, H } from './common.mjs';

const [mode = 'parcours', label = 'run'] = process.argv.slice(2);
const auth = JSON.parse(fs.readFileSync('/home/claude/banc/auth.json', 'utf8'));
const OUT = '/home/claude/banc/out';
fs.mkdirSync(OUT, { recursive: true });

const { browser, context } = await launch();
await context.addInitScript(() => localStorage.setItem('lyon_diag', '1'));
const page = await openGame(context, auth);
await enterArena(page);

// Mannequins adverses (mêmes places à chaque essai) + pilote de caméra
await page.evaluate(() => {
  const g = window.__game, O = 20000;
  const FOES = [
    { id: 'banc-a', p: [O - 18, 0, 26], ry: Math.PI, wpn: 1 },  // 14 m du point de vue de référence
    { id: 'banc-b', p: [O - 14, 0, 17], ry: Math.PI, wpn: 12 }, // 23 m, devant un faisceau dans la brume
    { id: 'banc-c', p: [O - 18, 0, -3], ry: Math.PI, wpn: 10 }, // 43 m, au fond de la brume
    { id: 'banc-d', p: [O - 40, 0, 27], ry: Math.PI, wpn: 1 },  // vu depuis la fin du parcours
  ];
  for (const f of FOES) g.net.inject({ t: 'pjoin', id: f.id, name: 'Ennemi', p: f.p, ry: f.ry, bot: 1 });
  for (const f of FOES) g.remotes.setTeam(f.id, 0, true); // équipe relative 0 = ADVERSAIRE
  let sent = 0;
  g.ctx.updatables.push(() => {
    const t = performance.now();
    if (t - sent < 66) return;
    sent = t;
    g.net.inject({ t: 'states', s: FOES.map((f) => [f.id, f.p[0], f.p[1], f.p[2], f.ry, 0, 0, 0, 0, 0, 0, 0, f.wpn, 0]) });
  });
  // Parcours (repère local de la place, lacet 0 = regard vers -z)
  const K = [
    [0, 0, 37, 0], [8, -40, 37, -0.4], [13, -60, 33, -0.8],
    [20, -60, 2, -Math.PI / 2], [28, -36, 0, -Math.PI / 2], [30, -36, 0, -1.2],
  ];
  const at = (t) => {
    t = Math.max(0, Math.min(30, t));
    let i = 0;
    while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], u = (t - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u];
  };
  window.__banc = { path: null, at };
  g.ctx.updatables.push(() => {
    const B = window.__banc;
    if (!B.path) return;
    const [x, z, yaw] = B.path.fixed ?? at((performance.now() - B.path.t0) / 1000);
    g.controls.teleport(O + x, 0, z, yaw);
    g.controls.setLook(yaw, B.path.pitch ?? -0.02);
  });
});

// Mesure : timestamps rAF (le rendu SwiftShader/llvmpipe est fait sur le CPU,
// l'écart entre deux images est donc le vrai temps de trame)
async function measure(seconds) {
  return page.evaluate((sec) => new Promise((resolve) => {
    const g = window.__game;
    const dts = [], calls = [], tris = [];
    let last = 0;
    const end = performance.now() + sec * 1000;
    function tick(ts) {
      if (last) dts.push(ts - last);
      last = ts;
      calls.push(g.renderer.info.render.calls);
      tris.push(g.renderer.info.render.triangles);
      if (ts < end) requestAnimationFrame(tick);
      else resolve({ dts, calls, tris });
    }
    requestAnimationFrame(tick);
  }), seconds);
}
const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
function stats(r) {
  return {
    frames: r.dts.length, median: +q(r.dts, 0.5).toFixed(1), p95: +q(r.dts, 0.95).toFixed(1),
    fps: +(1000 / avg(r.dts)).toFixed(1), calls: Math.round(avg(r.calls)), trisK: Math.round(avg(r.tris) / 1000),
  };
}

const env = await page.evaluate(() => {
  const g = window.__game;
  const gl = g.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const v = new (g.camera.position.constructor)();
  g.renderer.getDrawingBufferSize(v);
  return {
    gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?', buffer: [v.x, v.y],
    pixelRatio: g.renderer.getPixelRatio(), palier: g.quality.level, postfx: g.post.enabled,
    cores: navigator.hardwareConcurrency, ua: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0],
  };
});
console.log('ENV', JSON.stringify({ ...env, viewport: [W, H] }));

const hideHud = () => page.addStyleTag({ content: 'body > *:not(#app) { visibility: hidden !important; } #app ~ * { visibility: hidden !important; }' });

if (mode === 'parcours') {
  // chauffe : un passage complet (shaders, avatars, gouttes accumulées)
  await page.evaluate(() => { window.__banc.path = { t0: performance.now() }; });
  await page.waitForTimeout(31000);
  const runs = [];
  for (let k = 0; k < 2; k++) {
    await page.evaluate(() => { window.__banc.path = { t0: performance.now() }; });
    const r = await measure(30);
    runs.push(r);
    console.log('PASSAGE', k + 1, JSON.stringify(stats(r)));
  }
  const all = { dts: runs.flatMap((r) => r.dts), calls: runs.flatMap((r) => r.calls), tris: runs.flatMap((r) => r.tris) };
  const s = stats(all);
  console.log('TOTAL', JSON.stringify(s));
  fs.writeFileSync(`${OUT}/parcours-${label}.json`, JSON.stringify({ env, ...s, runs: runs.map(stats), dts: all.dts }));
} else if (mode === 'profil') {
  await page.evaluate(() => { window.__banc.path = { fixed: [-36, 0, -Math.PI / 2] }; });
  await page.waitForTimeout(25000);
  const res = {};
  const step = async (name, on, off) => {
    if (on) await page.evaluate(on);
    await page.waitForTimeout(2500);
    res[name] = stats(await measure(8));
    console.log(name.padEnd(22), JSON.stringify(res[name]));
    if (off) await page.evaluate(off);
  };
  await step('reference');
  if (!process.env.SKIP_POST) { await step("sans AO", () => window.__game.post.setAO(false), () => window.__game.post.setAO(true));
  await step('sans bloom', () => { window.__game.post.composer.passes[2].enabled = false; }, () => { window.__game.post.composer.passes[2].enabled = true; });
  await step('sans etalonnage', () => { window.__game.post.composer.passes[4].enabled = false; }, () => { window.__game.post.composer.passes[4].enabled = true; }); }
  await step('sans MSAA', () => { const c = window.__game.post.composer; for (const rt of [c.renderTarget1, c.renderTarget2]) { rt.samples = 0; rt.dispose(); } },
    () => { const c = window.__game.post.composer; for (const rt of [c.renderTarget1, c.renderTarget2]) { rt.samples = 4; rt.dispose(); } });
  await step('MSAA x2', () => { const c = window.__game.post.composer; for (const rt of [c.renderTarget1, c.renderTarget2]) { rt.samples = 2; rt.dispose(); } },
    () => { const c = window.__game.post.composer; for (const rt of [c.renderTarget1, c.renderTarget2]) { rt.samples = 4; rt.dispose(); } });
  if (!process.env.ONLY_MSAA) await step('sans transparents', () => {
    const hid = []; window.__game.ctx.scene.traverse((o) => { const m = o.material; if (o.visible && m && !Array.isArray(m) && m.transparent) { o.visible = false; hid.push(o); } });
    window.__hid = hid;
  }, () => { for (const o of window.__hid) o.visible = true; });
  if (!process.env.ONLY_MSAA) {
  await step('sans gouttes', () => { const p = window.__game.post; p._sd = p.setDrops; p.setDrops = () => p._sd(0); }, () => { const p = window.__game.post; p.setDrops = p._sd; });
  await step('sans ombres', () => { window.__game.renderer.shadowMap.enabled = false; }, () => { window.__game.renderer.shadowMap.enabled = true; });
  await step('sans post (direct)', () => window.__game.post.setEnabled(false), () => window.__game.post.setEnabled(true));
  }
  await step('reference (fin)');
  fs.writeFileSync(`${OUT}/profil-${label}.json`, JSON.stringify({ env, res }, null, 1));
} else if (mode === 'capture') {
  await page.evaluate(() => { window.__banc.path = { fixed: [-20, 40, 0] }; });
  await page.waitForTimeout(25000); // gouttes accumulées comme en jeu
  await hideHud();
  // éclairs calés sur l'horloge : on attend une image sans éclair
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/capture-${label}.png` });
  console.log('capture', `${OUT}/capture-${label}.png`);
}
await browser.close();
