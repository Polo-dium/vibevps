// BANC DE L'ARRIVÉE (29/12/2026, Polo : « des freezes entre le menu de chargement et quand on drop sur la map ») : le vrai
// parcours (chargement, carte « Où tomber ? », saut, premières secondes au sol), chaque image relevée avec ce qui l'a retenue.
//   node tools/banc-arrivee.mjs [--muet] [--palier=eleve] [--choix=6] [--sol=12] [--lieu=bellecour] [--url=http://127.0.0.1:5173] [--query=…] [--vues=dossier]
// (rendu logiciel : le temps passé DANS le dessin ne vaut pas celui d'une carte graphique ; les envois et le calcul, si)
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => { const a = process.argv.find((v) => v === `--${n}` || v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) || '1' : d; };
const URL = arg('url', 'http://127.0.0.1:5173'), t0 = Date.now(), dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--js-flags=--max-old-space-size=${arg("tas", 4096)}`] });
const page = await b.newPage({ viewport: { width: +arg('l', 640), height: +arg('h', 400) } });
page.on('pageerror', (e) => dit('ERREUR', e.message));
await page.addInitScript(([p, muet]) => {
  for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v);
  // octets envoyés, programmes liés, premiers dessins d'un programme
  const P = WebGL2RenderingContext.prototype, G = (window.__envoi = { mo: 0, prog: 0, tex: 0, gl: 0 });
  const enrobe = (n, f) => { const o = P[n]; P[n] = function () { const t = performance.now(), r = muet && /^buffer/.test(n) ? undefined : o.apply(this, arguments); G.gl += performance.now() - t; f?.(arguments); return r; }; };
  for (const n of ['bufferSubData', 'bufferData']) enrobe(n, (a) => { const d = n === 'bufferData' ? a[1] : a[2]; G.mo += (typeof d === 'number' ? 0 : n === 'bufferSubData' && a[4] ? a[4] * d.BYTES_PER_ELEMENT : d?.byteLength ?? 0) / 1e6; });
  enrobe('linkProgram', () => { G.prog++; }); for (const n of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'generateMipmap']) enrobe(n, () => { G.tex++; });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'getProgramParameter', 'readPixels']) enrobe(n);
  // --muet : les ordres de dessin ne sont pas exécutés (ils prenaient des secondes ici, et toute la mémoire) ; calcul, envois et programmes restent
  if (muet) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[n] = () => {};
}, [arg('palier', 'eleve'), !!arg('muet', '')]);
await page.goto(`${URL}/?nocadre&debug&meteo=clair&noclips&ciel&${arg('query', '')}`); await page.fill('input[placeholder="Ton pseudo"]', `Chute${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 100000 });
await page.waitForFunction(() => window.__game?.arrivee?.ouvert, null, { timeout: 300000, polling: 50 }); dit('carte ouverte');
await page.evaluate(() => {
  const g = window.__game, B = g.ctx.boite, L = (window.__img = []), G = window.__envoi, m0 = B.marque, a0 = B.animer; let deb = 0, der = 0, parts = {}, upd = [], av = { ...G }, phase = 'choix', dn = 0; window.__phase = (p) => { phase = p; };
  B.marque = (n) => { const t = performance.now(); if (n) { parts[n] = (parts[n] ?? 0) + t - der; der = t; if (n === 'envoi du rendu') dn = t; } else { if (deb) L.push({ phase: g.arrivee.ouvert?.etat ?? phase, t: deb, ms: t - deb, js: dn - deb, parts, upd, tas: performance.memory.usedJSHeapSize / 1e6, mo: G.mo - av.mo, prog: G.prog - av.prog, noms: G.prog > av.prog ? g.renderer.info.programs.slice(av.prog - G.prog).map((q) => `${q.name || q.type}:${String(q.cacheKey).slice(0, 60)}`).join(' § ') : '', tex: G.tex - av.tex, gl: G.gl - av.gl }); av = { ...G }; deb = der = t; parts = {}; upd = []; } return m0(n); };
  B.animer = (dt) => { for (const f of g.ctx.updatables) { const a = performance.now(); f(dt); const d = performance.now() - a; if (d > 2) upd.push([`${f.nomBoite ?? ''}[${String(f).replace(/\s+/g, ' ').slice(0, 90)}]`, d]); } };
});
if (arg('lieu', '')) await page.evaluate((id) => window.__game.arrivee.ouvert.choisir(id), arg('lieu'));
await page.waitForTimeout(+arg('choix', 6) * 1000); dit('saut', await page.evaluate(() => JSON.stringify({ ...window.__prechauffe, av: window.__game.prechauffe?.avancement })));
await page.evaluate(() => { window.__phase('chute'); window.__game.arrivee.ouvert.sauter(); }); let fini = false; const vues = arg('vues', ''); // --vues=/tmp/x : une photo de l'écran toutes les demi-secondes, avec l'étape
const guet = vues && (async () => { fs.mkdirSync(vues, { recursive: true }); for (let i = 0; !fini && i < 60; i++) { const e = await page.evaluate(() => window.__game.arrivee.ouvert?.etat ?? 'sol'); await page.screenshot({ path: `${vues}/${String(i).padStart(2, '0')}-${e}.jpg`, type: 'jpeg', quality: 70 }).catch(() => {}); await page.waitForTimeout(300); } })();
await page.waitForFunction(() => !window.__game.arrivee.ouvert, null, { timeout: 200000, polling: 50 }); dit('au sol'); if (guet) { await page.waitForTimeout(1500); fini = true; await guet; }
await page.evaluate(() => window.__phase('sol')); await page.waitForTimeout(+arg('sol', 12) * 1000); const L = await page.evaluate(() => window.__img); const r = Math.round;
for (const p of ['choix', 'attente', 'repetition', 'chute', 'sol']) {
  const M = L.filter((i) => i.phase === p); if (!M.length) continue; const s = M.map((i) => i.js).sort((a, b) => a - b), som = (k) => M.reduce((a, i) => a + i[k], 0), P = {}; for (const i of M) for (const k in i.parts) P[k] = (P[k] ?? 0) + i.parts[k];
  dit(`== ${p} : ${M.length} images en ${(som('ms') / 1000).toFixed(1)} s, calcul médian ${r(s[s.length >> 1])} ms, 95 % ${r(s[Math.floor(s.length * 0.95)])}, pire ${r(s.at(-1))} · hors dessin pire ${r(Math.max(...M.map((i) => i.js - i.gl)))} · ${r(som('mo'))} Mo envoyés, ${som('prog')} programmes, ${som('tex')} textures · tas ${r(M[0].tas)} → ${r(Math.max(...M.map((i) => i.tas)))} → ${r(M.at(-1).tas)}`);
  console.log('   ', Object.entries(P).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${r(v / M.length)}`).join(', '));
  for (const i of [...M].sort((a, b) => b.js - a.js).slice(0, +arg('pires', 8))) console.log(`    +${((i.t - M[0].t) / 1000).toFixed(1)} s : ${r(i.js)} ms (WebGL ${r(i.gl)}) ${i.mo.toFixed(1)} Mo, ${i.prog} prog, ${i.tex} tex | ${Object.entries(i.parts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${r(v)}`).join(', ')} | ${i.upd.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${r(v)}`).join(' ; ')}${['chute', 'repetition'].includes(p) && i.noms ? ` | ${i.noms.slice(0, 400)}` : ''}`);
}
fs.writeFileSync(arg('out', '/tmp/arrivee.json'), JSON.stringify(L)); await b.close();
