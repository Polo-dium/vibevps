// Banc de DÉMARRAGE (15/12/2026) : combien de temps l'onglet reste bloqué
// pendant la construction de la ville, et quelles étapes pèsent le plus.
// Profileur processeur (CDP) du chargement jusqu'au monde prêt ; tâches
// longues relevées dans la page. Usage :
//   node tools/banc-demarrage.mjs [--palier=bas] [--url=http://localhost:5173/]
//                                 [--fonction=buildRealCity] [--profondeur=1]
import fs from 'node:fs';

const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const PALIER = arg('palier', 'bas');
const URL = arg('url', 'http://localhost:5173/');
const FN = arg('fonction', 'buildRealCity');
const DEPTH = +arg('profondeur', 1);

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(([p]) => {
  localStorage.setItem('lyon_quality', p);
  localStorage.setItem('lyon_quality_manual', '1');
  localStorage.setItem('lyon_lang', 'fr');
  localStorage.setItem('lyon_tuto_done', '1');
  // MÉMOIRE GPU RÉELLE : tampons et textures alloués par WebGL (octets vivants)
  window.__gpu = { buf: 0, tex: 0, nbuf: 0, ntex: 0 };
  {
    const P = WebGL2RenderingContext.prototype, sizes = new WeakMap(), tsz = new WeakMap();
    const bound = new WeakMap();
    const oBind = P.bindBuffer, oData = P.bufferData, oDel = P.deleteBuffer;
    P.bindBuffer = function (t, b) { (bound.get(this) ?? bound.set(this, {}).get(this))[t] = b; return oBind.call(this, t, b); };
    P.bufferData = function (t, d, u, ...r) {
      const b = bound.get(this)?.[t];
      const n = typeof d === 'number' ? d : d?.byteLength ?? 0;
      if (d && typeof d === 'object') (window.__up ??= new Map()).set(d, n);
      if (b) { window.__gpu.buf += n - (sizes.get(b) ?? 0); if (!sizes.has(b)) window.__gpu.nbuf++; sizes.set(b, n); }
      return oData.call(this, t, d, u, ...r);
    };
    P.deleteBuffer = function (b) { if (b && sizes.has(b)) { window.__gpu.buf -= sizes.get(b); window.__gpu.nbuf--; sizes.delete(b); } return oDel.call(this, b); };
    const tb = new WeakMap();
    const oBT = P.bindTexture, oTS = P.texStorage2D, oTI = P.texImage2D, oDT = P.deleteTexture, oTS3 = P.texStorage3D;
    P.bindTexture = function (t, x) { (tb.get(this) ?? tb.set(this, {}).get(this))[t] = x; return oBT.call(this, t, x); };
    const add = (gl, t, n) => { const x = tb.get(gl)?.[t]; if (!x) return; window.__gpu.tex += n - (tsz.get(x) ?? 0); if (!tsz.has(x)) window.__gpu.ntex++; tsz.set(x, n); };
    P.texStorage2D = function (t, lv, f, w, h) { add(this, t, w * h * 4 * (lv > 1 ? 1.33 : 1) * (t === this.TEXTURE_CUBE_MAP ? 6 : 1)); return oTS.apply(this, arguments); };
    P.texStorage3D = function (t, lv, f, w, h, dd) { add(this, t, w * h * dd * 4); return oTS3.apply(this, arguments); };
    P.texImage2D = function (t, lv, f, a, b) { if (lv === 0 && typeof a === 'number' && typeof b === 'number') add(this, t === this.TEXTURE_2D ? t : this.TEXTURE_CUBE_MAP, a * b * 4); return oTI.apply(this, arguments); };
    P.deleteTexture = function (x) { if (x && tsz.has(x)) { window.__gpu.tex -= tsz.get(x); window.__gpu.ntex--; tsz.delete(x); } return oDT.call(this, x); };
  }
  // TEMPS PASSÉ DANS WebGL par famille d'appel et par étape (17/12/2026) :
  // en rendu logiciel la compilation des shaders et les premiers dessins sont
  // des appels bloquants que le profil range dans « (program) »
  {
    const P = WebGL2RenderingContext.prototype, G = (window.__glt = {});
    const etape = () => { const e = window.__etapes; return e?.length ? e[e.length - 1][0] : 'avant la ville'; };
    const wrap = (name, fam) => {
      const o = P[name]; if (!o) return;
      P[name] = function () {
        const t = performance.now(); const r = o.apply(this, arguments); const d = performance.now() - t;
        const k = etape() + ' | ' + fam; const g = G[k] ?? (G[k] = [0, 0]); g[0] += d; g[1]++;
        return r;
      };
    };
    for (const n of ['compileShader', 'linkProgram']) wrap(n, 'compil');
    for (const n of ['getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation']) wrap(n, 'état prog.');
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(n, 'dessin');
    for (const n of ['bufferData', 'bufferSubData']) wrap(n, 'tampons');
    for (const n of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'texImage3D', 'generateMipmap', 'compressedTexImage2D']) wrap(n, 'textures');
    for (const n of ['readPixels', 'clientWaitSync', 'finish', 'blitFramebuffer', 'clear']) wrap(n, 'synchro/cibles');
    const oCreate = P.createProgram;
    P.createProgram = function () { const k = etape() + ' | programmes'; const g = G[k] ?? (G[k] = [0, 0]); g[1]++; return oCreate.apply(this, arguments); };
  }
  window.__longues = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longues.push([Math.round(e.startTime), Math.round(e.duration)]); })
    .observe({ type: 'longtask', buffered: true });
}, [PALIER]);
const recus = new Map(); // octets transférés par fichier
page.on('response', async (r) => {
  try { const b = await r.body(); recus.set(r.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0], b.length); } catch {}
});
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
await cdp.send('Profiler.start');
// --tas : échantillonneur du tas (objets ENCORE VIVANTS à la fin, par lieu d'allocation)
const TAS = process.argv.includes('--tas');
if (TAS) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 65536 }); }
const t0 = Date.now();
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'debug&meteo=clair', { waitUntil: 'load', timeout: 120000 });
// écran d'accueil (serveur de prod) : pseudo puis « Entrer »
const pseudo = page.locator('input[placeholder="Ton pseudo"]');
if (await pseudo.isVisible({ timeout: 30000 }).catch(() => false)) {
  await pseudo.fill('banc' + (Date.now() % 100000));
  await page.getByText('ENTRER DANS LA VILLE').click({ noWaitAfter: true });
}
const tEntree = Date.now() - t0;
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 900000, polling: 500 });
const pret = Date.now() - t0;
// (17/12/2026) le monde est bâti, mais le chargement finit à la PREMIÈRE
// IMAGE (shaders + rendu de préchauffage) : on l'attend aussi
await page.waitForFunction(() => (window.__etapes ?? []).some((e) => e[0] === 'Première image'), null, { timeout: 900000, polling: 250 });
const premiere = Date.now() - t0;
await page.waitForTimeout(3000);
const { profile } = await cdp.send('Profiler.stop');
const longues = await page.evaluate(() => window.__longues);
const etapes = await page.evaluate(() => window.__etapes ?? []);
const glt = await page.evaluate(() => window.__glt);

// temps total (soi + descendants) de chaque nœud du profil
const dt = (profile.endTime - profile.startTime) / 1000 / Math.max(1, profile.samples.length); // ms par échantillon
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
for (const s of profile.samples) self.set(s, (self.get(s) ?? 0) + dt);
const total = new Map();
const tot = (id) => {
  if (total.has(id)) return total.get(id);
  const n = nodes.get(id);
  let t = self.get(id) ?? 0;
  for (const c of n.children ?? []) t += tot(c);
  total.set(id, t);
  return t;
};
for (const id of nodes.keys()) tot(id);
// enfants (cumulés par nom) des nœuds `FN`, sur `DEPTH` niveaux
const agg = new Map();
let fnTotal = 0;
const walk = (id, d) => {
  for (const c of nodes.get(id).children ?? []) {
    const n = nodes.get(c);
    const name = `${n.callFrame.functionName || '(anonyme)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    if (d === 1) agg.set(name, (agg.get(name) ?? 0) + total.get(c));
    if (d < DEPTH) walk(c, d + 1);
  }
};
for (const [id, n] of nodes) if (n.callFrame.functionName === FN) { fnTotal += total.get(id); walk(id, 1); }
const lst = [...agg].sort((a, b) => b[1] - a[1]).slice(0, 30);
console.log(`palier ${PALIER} — entrée à ${(tEntree / 1000).toFixed(1)} s, monde prêt en ${(pret / 1000).toFixed(1)} s, PREMIÈRE IMAGE à ${(premiere / 1000).toFixed(1)} s`);
console.log(`tâches longues : ${longues.length}, la plus longue ${Math.max(0, ...longues.map((l) => l[1]))} ms, total ${longues.reduce((s, l) => s + l[1], 0)} ms`);
console.log(longues.filter((l) => l[1] > 1000).map(([s, d]) => `  à ${(s / 1000).toFixed(1)} s : ${(d / 1000).toFixed(1)} s`).join('\n'));
console.log('durée jusqu’à la pause suivante :');
etapes.forEach(([l, t], i) => console.log(`  ${(((etapes[i + 1]?.[1] ?? t) - t) / 1000).toFixed(2).padStart(6)} s  ${l}`));
console.log('WebGL (bloquant) par étape et famille :');
Object.entries(glt).filter(([, v]) => v[0] > 300 || (v[0] === 0 && v[1] > 0)).sort((a, b) => b[1][0] - a[1][0])
  .forEach(([k, [t, n]]) => console.log(`  ${(t / 1000).toFixed(2).padStart(6)} s  ${String(n).padStart(6)}×  ${k}`));
// temps PROPRE par fonction sur tout le chargement (où le processeur passe vraiment)
const propre = new Map();
for (const [id, t] of self) {
  const f = nodes.get(id).callFrame;
  const k = `${f.functionName || '(anonyme)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
  propre.set(k, (propre.get(k) ?? 0) + t);
}
console.log('temps propre (tout le chargement) :');
[...propre].sort((a, b) => b[1] - a[1]).slice(0, +arg('propres', 25)).forEach(([k, t]) => console.log(`  ${(t / 1000).toFixed(2).padStart(6)} s  ${k}`));
console.log(`${FN} : ${(fnTotal / 1000).toFixed(1)} s — étapes :`);
for (const [n, t] of lst) console.log(`  ${(t / 1000).toFixed(2).padStart(6)} s  ${n}`);
// MÉMOIRE (17/12/2026) : tas JS après ramasse-miettes, téléchargements,
// géométries et textures de la scène (estimation de la mémoire GPU)
await cdp.send('HeapProfiler.enable');
await cdp.send('HeapProfiler.collectGarbage');
const tas = await cdp.send('Runtime.getHeapUsage');
const gpu = await page.evaluate(() => {
  const { renderer } = window.__game; const scene = window.__game.ctx.scene;
  const geos = new Set(), texs = new Set();
  const parNom = new Map();
  const addTex = (t) => { if (t?.isTexture) texs.add(t); };
  scene.traverse((o) => {
    // les originaux des tuiles ont quitté la scène : on suit userData.tiles
    const g = o.geometry;
    if (g && !geos.has(g)) {
      geos.add(g);
      let b = 0;
      for (const a of Object.values(g.attributes)) b += a.array?.byteLength ?? 0;
      if (g.index) b += g.index.array.byteLength;
      if (o.isInstancedMesh) b += o.instanceMatrix.array.byteLength + (o.instanceColor?.array.byteLength ?? 0);
      const k = (o.name || o.material?.name || o.type).slice(0, 40);
      parNom.set(k, (parNom.get(k) ?? 0) + b);
    }
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) for (const v of Object.values(m)) addTex(v);
    for (const m of ms) for (const u of Object.values(m.uniforms ?? {})) addTex(u?.value);
  });
  let tb = 0; const texList = [];
  for (const t of texs) {
    const im = t.image; const w = im?.width ?? im?.data?.width ?? 0, h = im?.height ?? 0;
    const bpp = t.isDataTexture && im?.data ? im.data.BYTES_PER_ELEMENT * 4 : 4;
    const b = w * h * bpp * (t.generateMipmaps !== false ? 1.33 : 1) * (t.isCubeTexture ? 6 : 1);
    tb += b; texList.push([(t.name || t.source?.data?.src?.split('/').pop() || `${w}x${h}`), Math.round(b / 1e6 * 10) / 10]);
  }
  let gb = 0; for (const v of parNom.values()) gb += v;
  return {
    info: renderer.info.memory, geoMo: Math.round(gb / 1e6), texMo: Math.round(tb / 1e6),
    topGeo: [...parNom].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, b]) => [k, Math.round(b / 1e5) / 10]),
    topTex: texList.sort((a, b) => b[1] - a[1]).slice(0, 10),
  };
});
if (TAS) {
  const { profile: hp } = await cdp.send('HeapProfiler.getSamplingProfile');
  const parFn = new Map(), parFichier = new Map();
  // remonter chaque allocation jusqu'à la première fonction du jeu (/src/)
  const walkH = (n, pile) => {
    const f = n.callFrame, nom = `${f.functionName || '(anonyme)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
    const p2 = f.url.includes('/src/') ? [...pile, nom] : pile;
    if (n.selfSize) {
      const k = p2.slice(-2).join(' ← ') || nom;
      parFn.set(k, (parFn.get(k) ?? 0) + n.selfSize);
      const fic = (p2.at(-1) ?? nom).split(' ')[1]?.split(':')[0] ?? '?';
      parFichier.set(fic, (parFichier.get(fic) ?? 0) + n.selfSize);
    }
    for (const c of n.children) walkH(c, p2);
  };
  walkH(hp.head, []);
  console.log('\nTAS VIVANT par fichier :');
  [...parFichier].sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([k, b]) => console.log(`  ${(b / 1e6).toFixed(1).padStart(7)} Mo  ${k}`));
  console.log('par lieu (appelant ← fonction) :');
  [...parFn].sort((a, b) => b[1] - a[1]).slice(0, 35).forEach(([k, b]) => console.log(`  ${(b / 1e6).toFixed(1).padStart(7)} Mo  ${k}`));
}
const EVAL = arg('eval', '');
if (EVAL) console.log('EVAL', JSON.stringify(await page.evaluate(fs.readFileSync(EVAL, 'utf8')), null, 1));
const dl = [...recus].sort((a, b) => b[1] - a[1]);
console.log(`\nMÉMOIRE — tas JS ${(tas.usedSize / 1e6).toFixed(0)} Mo / ${(tas.totalSize / 1e6).toFixed(0)} Mo`);
console.log(`téléchargé : ${(dl.reduce((s, d) => s + d[1], 0) / 1e6).toFixed(1)} Mo en ${dl.length} fichiers`);
dl.slice(0, 12).forEach(([u, b]) => console.log(`  ${(b / 1e6).toFixed(2).padStart(6)} Mo  ${u}`));
const vrai = await page.evaluate(() => window.__gpu);
const parMaillage = await page.evaluate(() => {
  const up = window.__up ?? new Map(), seen = new Set(), out = new Map();
  window.__game.ctx.scene.traverse((o) => {
    const g = o.geometry; if (!g) return;
    let b = 0;
    for (const a of [...Object.values(g.attributes), g.index]) if (a && up.has(a.array) && !seen.has(a.array)) { seen.add(a.array); b += up.get(a.array); }
    if (o.isInstancedMesh && up.has(o.instanceMatrix.array) && !seen.has(o.instanceMatrix.array)) { seen.add(o.instanceMatrix.array); b += up.get(o.instanceMatrix.array); }
    if (!b) return;
    let q = o, k = o.name;
    while (!k && q.parent) { q = q.parent; k = q.name; }
    const attrs = Object.keys(g.attributes).sort().join('+') + (g.index ? '+idx' : '');
    k = (o.isBatchedMesh ? 'LOT ' : '') + (k || `${o.userData.cityTile ? 'tuile-ville' : o.userData.tileOf ? 'tuile:' + (o.userData.tileOf.name || '?') : o.type} ${o.material?.type ?? ''} [${attrs}]`);
    out.set(k, (out.get(k) ?? 0) + b);
  });
  let rest = 0; for (const [a, n] of up) if (!seen.has(a)) rest += n;
  return [...out].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, b]) => [k, Math.round(b / 1e5) / 10]).concat([['(hors scène / non retrouvé)', Math.round(rest / 1e5) / 10]]);
});
console.log(`GPU RÉEL (WebGL) : tampons ${(vrai.buf / 1e6).toFixed(0)} Mo (${vrai.nbuf}), textures ~${(vrai.tex / 1e6).toFixed(0)} Mo (${vrai.ntex})`);
parMaillage.forEach(([k, m]) => console.log(`  ${String(m).padStart(6)} Mo  ${k}`));
console.log(`GPU estimé : géométries ${gpu.geoMo} Mo, textures ${gpu.texMo} Mo (three : ${JSON.stringify(gpu.info)})`);
gpu.topGeo.forEach(([k, m]) => console.log(`  ${String(m).padStart(6)} Mo  ${k}`));
console.log('textures :');
gpu.topTex.forEach(([k, m]) => console.log(`  ${String(m).padStart(6)} Mo  ${k}`));
await browser.close();
