// LA PHOTO DU CIEL (28/12/2026) : le Lyon DU JEU vu d'à plomb, carreau par carreau, pour la carte d'arrivée
// (client/src/ui/arrivee.js). À refaire quand la ville change vraiment ; nouveau nom de fichier (gardé un an).
//   node tools/photo-ville.mjs --url=http://localhost:5173 --sortie=/tmp/photo --saison=hiver [--lignes=0-3]
// puis   python3 tools/photo-ville.py /tmp/photo client/public/photo/lyon-hiver-v1.webp
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const A = Object.fromEntries(process.argv.slice(2).map((s) => s.replace(/^--/, '').split('='))), N = 12, DEMI = 3500, PAS = (2 * DEMI) / N, PX = Number(A.px ?? 512);
const [l0, l1] = (A.lignes ?? `0-${N - 1}`).split('-').map(Number); fs.mkdirSync(A.sortie, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: PX, height: PX } });
p.on('pageerror', (e) => console.log('ERR', e.message));
const T = Math.floor(Date.now() / 6e5) * 6e5 + 0.3 * 6e5; await p.addInitScript(([t, pal]) => { Date.now = () => t; for (const [k, v] of [['lyon_quality', pal], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1']]) localStorage.setItem(k, v); }, [T, A.palier ?? 'bas']);
await p.goto(`${A.url}/?debug&noloin&meteo=clair&saison=${A.saison ?? 'hiver'}&noarrivee&${A.query ?? ''}`); await p.fill('input[placeholder="Ton pseudo"]', `Photo${Date.now() % 1e6}`); await p.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await p.waitForFunction(() => window.__game?.ctx?.pois?.length > 1 && window.__game.hifi !== undefined, null, { timeout: 500000 }); console.log('ville prête');
// la vraie ville dessinée sur tout le carreau, et la ville légère (photo aérienne) déjà là pour les bords
await p.evaluate(() => { const x = window.__game.ctx; for (const k of ['viewDistance', 'porteeVisee']) Object.defineProperty(x, k, { get: () => 1100, set() {}, configurable: true }); x.couronne?.charger?.(); });
await p.waitForFunction(() => !window.__game.ctx.couronne || ['pret', 'echec'].includes(window.__game.ctx.couronne.etat), null, { timeout: 200000 }).catch(() => console.log('bords absents')); await p.waitForTimeout(3000);
await p.evaluate(([PAS, PX]) => {
  const g = window.__game, x = g.ctx, cam = g.camera, haut = 700, m = cam.updateProjectionMatrix.bind(cam); globalThis.__forcePhase = 0.36; window.__ou = [0, 0]; window.__img = 0;
  cam.updateProjectionMatrix = () => { if (!x.cameraLibre) return m(); const n = 1, f = 1600, s = PAS / 2; cam.projectionMatrix.set(1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), -(f + n) / (f - n), 0, 0, 0, 1); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); };
  x.cameraLibre = (c) => { c.position.set(window.__ou[0], haut, window.__ou[1]); c.rotation.set(-Math.PI / 2, 0, 0, 'XYZ'); c.quaternion.setFromEuler(c.rotation); };
  const R = g.post.render, sc = cam.parent ?? (() => { let o = x.scene; return o; })(); let der = [];
  g.post.render = (...a) => { const s = x.scene, f = s.fog, d = f?.density; if (f && d != null) f.density = 0; const c = []; s.traverse((o) => { if (o.visible && (o.isSprite || o.userData.repereJeu || /^(lueur|repere)/.test(o.name))) { o.visible = false; c.push(o); } }); const r = R(...a); for (const o of c) o.visible = true; if (f && d != null) f.density = d; window.__img++; der.push(g.renderer.info.render.triangles); if (der.length > 3) der.shift(); window.__stable = der.length === 3 && Math.max(...der) - Math.min(...der) < 0.02 * Math.max(1, der[0]); if (window.__veut) { window.__veut = false; window.__photo = g.renderer.domElement.toDataURL('image/jpeg', 0.93); } return r; };
  window.__viser = (X, Z) => { window.__ou = [X, Z]; der = []; window.__stable = false; window.__photo = null; g.controls.teleport(X, Math.max(0, x.terrainHeight(X, Z)) + 0.2, Z); };
}, [PAS, PX]);
for (let j = l0; j <= l1; j++) for (let i = Number(A.de ?? 0); i <= Number(A.a ?? N - 1); i++) {
  const f = `${A.sortie}/${j}_${i}.jpg`; if (fs.existsSync(f)) continue; const X = -DEMI + (i + 0.5) * PAS, Z = -DEMI + (j + 0.5) * PAS, t = Date.now();
  await p.evaluate(([X, Z]) => window.__viser(X, Z), [X, Z]); await p.waitForTimeout(Number(A.pause ?? 2200)); await p.waitForFunction(() => window.__stable, null, { timeout: 25000 }).catch(() => {}); await p.evaluate(() => { window.__veut = true; }); await p.waitForFunction(() => window.__photo, null, { timeout: 40000 });
  fs.writeFileSync(f, Buffer.from((await p.evaluate(() => window.__photo)).split(',')[1], 'base64')); console.log(j, i, ((Date.now() - t) / 1000).toFixed(1));
}
await b.close();
