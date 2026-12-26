// Lyon survolé (world/lyonLoin.js) : les vues des captures de Polo, images et compteurs. Serveur + Vite + vraie carte.
//   node tools/banc-ciel.mjs [--url=…] [--palier=bas] [--portee=2400] [--out=/tmp/ciel] [--vues=a,b] [--nuit] [--query=vol=900]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) || '1' : d; };
const URL = arg('url', 'http://127.0.0.1:5173'), OUT = arg('out', '/tmp/ciel'), P = arg('palier', 'bas'), PORTEE = Number(arg('portee', 2400)), t0 = Date.now(); fs.mkdirSync(OUT, { recursive: true });
const dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const page = await b.newPage({ viewport: { width: Number(arg('largeur', 1000)), height: Math.round(Number(arg('largeur', 1000)) * 0.74) } });
page.on('pageerror', (e) => dit('ERREUR', e.message)); page.on('console', (m) => { if (/couronne|error|THREE/i.test(m.text()) && !/GPU stall|resource/.test(m.text())) dit(m.text().slice(0, 900)); });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); }, P);
if (arg('leger', '')) await page.route('**/lyon-osm.json*', async (r) => { const d = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../client/public/lyon-osm.json'))), n = Number(arg('leger')); d.buildings = d.buildings.filter((q, i) => i % n === 0); await r.fulfill({ json: d }); });
await page.goto(`${URL}/?nocadre&debug&meteo=${arg('meteo', 'clair')}&noclips&${arg('query', '')}`); await page.fill('input[placeholder="Ton pseudo"]', `Ciel${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 100000 });
await page.waitForFunction(() => window.__game?.ctx?.couronne, null, { timeout: 150000 }); await page.waitForTimeout(3000); dit('Lyon');
await page.evaluate(([n, portee]) => { globalThis.__forcePhase = n ? 0.75 : 0.22; const g = window.__game; g.state.definitionFigee = true; if (portee) { g.quality.preset.viewDistance = portee; g.ctx.refairePortee?.(); } globalThis.__orBudget = 700; g.controls.setFlying?.(true); g.state.flying = true; g.ctx.couronne.charger(); }, [!!arg('nuit', ''), PORTEE]);
for (let i = 0; i < 300; i++) { const s = await page.evaluate(() => window.__game.ctx.couronne.stats()); if (s.etat === 'echec' || (s.etat === 'pret' && !s.file)) { dit(JSON.stringify(s)); break; } await page.waitForTimeout(1000); }
await page.waitForTimeout(5000);
if (arg('eval', '')) dit(await page.evaluate(fs.readFileSync(arg('eval'), 'utf8')));
// [x, y, z, cap (0 = nord), tangage] : d'après les captures du 26/12/2026
const V = { gerland: [-401, 652, 2027, 2.9, -0.42], croisee: [2582, 900, -234, 1.5, -0.12], est: [3514, 900, 302, 1.5, -0.12], loin: [6813, 857, 3041, 1.1, -0.1], tetedor: [3112, 900, -1748, 2.1, -0.45], nord: [2683, 721, -4042, 0.9, -0.3], ouest: [-6640, 784, -3944, -2.1, -0.3], fourviere: [-560, 150, 100, -1.4, -0.1], bellecour: [0, 5, 30, 0.4, 0.02], piste: [2831, 120, 607, -1.2, -0.7], bas: [900, 320, 300, 1.4, -0.35] };
for (const n of arg('vues', Object.keys(V).join(',')).split(',')) {
  const v = V[n]; if (!v) continue;
  const s = await page.evaluate(async ([x, y, z, cap, tan]) => {
    const g = window.__game, c = g.controls, img = () => new Promise((r) => requestAnimationFrame(r)); if (y < 20) { c.setFlying?.(false); g.state.flying = false; y = g.ctx.terrainHeight(x, z) + 0.1; } else { c.setFlying?.(true); g.state.flying = true; }
    for (let i = 0; i < 30; i++) { c.position.set(x, y, z); c.velocity?.set?.(0, 0, 0); c.setLook(cap, tan); await img(); await new Promise((r) => setTimeout(r, 60)); }
    const r = g.renderer, a = r.info.autoReset; r.info.autoReset = false; r.info.reset(); c.position.set(x, y, z); await img(); await img(); const o = { calls: r.info.render.calls / 2, tri: r.info.render.triangles / 2 }; r.info.autoReset = a;
    return { ...o, vue: g.ctx.viewDistance, vol: g.ctx.couronne?.enVol, y: c.position.y };
  }, v);
  if (arg('noms', '')) dit(await page.evaluate(() => { const g = window.__game, T = g.renderer.getContext && window.__THREE, C = {}; g.camera.updateMatrixWorld(); const pr = g.camera.projectionMatrix.clone().multiply(g.camera.matrixWorldInverse), e = pr.elements, P = [[0, 1], [0, -1], [1, 1], [1, -1]].map(([k, s]) => { const v = [0, 1, 2, 3].map((q) => e[q * 4 + 3] + s * e[q * 4 + k]), l = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / l); });
    g.ctx.scene.traverseVisible((o) => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || (o.isInstancedMesh && !o.count)) return; if (o.frustumCulled !== false) { const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; if (s) { const c = s.center.clone().applyMatrix4(o.matrixWorld), r = s.radius * Math.max(1, o.matrixWorld.getMaxScaleOnAxis()); if (P.some((v) => v[0] * c.x + v[1] * c.y + v[2] * c.z + v[3] < -r)) return; } }
      let n = o.name; for (let q = o; !n && q; q = q.parent) n = q.name ? '…' + q.name : ''; n = (n || o.type + ':' + (o.userData.cityTile ? 'tuile' : o.material?.type)).replace(/-?[\d.]+(-?[\d.]+)*$/, ''); const tri = (o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : o.geometry.instanceCount !== undefined && Number.isFinite(o.geometry.instanceCount) ? o.geometry.instanceCount : 1); const c = (C[n] ??= [0, 0]); c[0]++; c[1] += tri; });
    return Object.entries(C).sort((a, b) => b[1][0] - a[1][0]).slice(0, 34).map(([n, [a, t]]) => `${n} ${a}/${Math.round(t / 1000)}k`).join(' · '); }));
  const im = await page.evaluate(() => new Promise((ok) => { const p = window.__game.post, r = p.render; p.render = (...a) => { const E = window.__game.camera, V = E.children.map((q) => q.visible); E.children.forEach((q) => { if (!q.isLight) q.visible = false; }); const o = r.apply(p, a); E.children.forEach((q, i) => { q.visible = V[i]; }); p.render = r; ok(window.__game.renderer.domElement.toDataURL('image/jpeg', 0.9)); return o; }; }));
  fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(im.split(',')[1], 'base64')); dit(n, Math.round(s.calls), 'appels', (s.tri / 1e6).toFixed(2), 'M triangles, portée', Math.round(s.vue), s.vol ? 'en vol' : 'au sol', 'y', s.y.toFixed(0));
}
await b.close();
