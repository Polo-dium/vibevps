#!/usr/bin/env node
// BANC DE L'AUTOROUTE (28/12/2026) : photos et pilote automatique, dans le vrai jeu.
//   node tools/banc-autoroute.mjs --url=http://localhost:5173 [--ville=ciel] [--palier=bas] [--lieux=s:d:vue,…]
//        [--pilote=s0,s1,…] [--type=f1] [--duree=30] [--out=/tmp/auto] [--nuit]
// lieux : abscisse en km, écart à l'axe (m), vue : r (route, au volant), h (de haut), g / d (regard à gauche / à droite)
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => process.argv.find((v) => v.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d, a = (n) => process.argv.includes(`--${n}`);
const URL = arg('url', 'http://localhost:5173'), OUT = arg('out', '/tmp/auto'), PAL = arg('palier', 'bas'), VILLE = arg('ville', 'ciel'), [W, H] = arg('size', '1100x620').split('x').map(Number), t0 = Date.now(), dit = (...x) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...x);
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await b.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => dit('ERREUR', e.message.slice(0, 400))); page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /autoroute|alpes|erreur|shader/i.test(t)) dit('·', t.slice(0, 600)); });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1' })) localStorage.setItem(k, v); globalThis.__autoBudget = 40; }, PAL);
await page.goto(`${URL}/?debug&nocadre&noclips&meteo=${arg('meteo', 'clair')}${VILLE === 'lyon' ? '' : `&ville=${VILLE}`}&arrivee=autoroute${arg('query', '') ? `&${arg('query', '')}` : ''}`);
await page.fill('input[placeholder="Ton pseudo"]', `Auto${Date.now() % 1e6}`, { timeout: 60000 }); await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
for (let k = 0; ; k++) { await page.waitForTimeout(1000); const e = await page.evaluate(() => [window.__game?.ctx?.autoroute?.etat ?? null, window.__game?.ctx?.alpes?.etat ?? null, window.__game?.ctx?.ville ?? null, window.__game?.ctx?.autoroute?.erreur ?? null]); if (e[0] === 'pret' || e[0] === 'echec') break; if (k % 15 === 14) dit('attente', JSON.stringify(e)); if (k > 240) throw new Error('trop long'); } dit('route prête', JSON.stringify(await page.evaluate(() => window.__game.ctx.autoroute.stats())));
for (let k = 0; k < 40 && !(await page.evaluate(() => !!window.__game.controls.vehicle)); k++) await page.waitForTimeout(500); // (arrivée par défaut)
if (!a('passages')) await page.evaluate(() => { window.__game.ctx.autoroute.passage.passe = 9; });
if (a('nuit')) await page.evaluate(() => { globalThis.__forcePhase = 0.75; }); else await page.evaluate((p) => { globalThis.__forcePhase = p; }, Number(arg('phase', '0.2')));
if (!a('hud')) await page.addStyleTag({ content: 'body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}' });
if (a('couronne')) for (let k = 0; k < 120; k++) { const e = await page.evaluate(() => { const c = window.__game.ctx.couronne; c?.charger?.(); globalThis.__orBudget = 1; return [c?.etat, c?.stats?.().file]; }); if (e[0] === 'pret' && !e[1]) { dit('pays de Lyon prêt'); break; } await page.waitForTimeout(1000); }
const L = arg('lieux', '').split(',').filter(Boolean);
for (const [n, l] of L.entries()) {
  const [s, d = '0', vue = 'r'] = l.split(':');
  await page.evaluate(async ([s, d, vue, type]) => {
    const g = window.__game, A = g.ctx.autoroute; await A.passage.lancer({ type, s, d, vF: 0 }); const c = g.controls; if (vue !== 'r') { c.vehicle && (c.vehicle.camYaw = null); }
    window.__vue = vue; if (!window.__vueOn) { window.__vueOn = 1; const post = g.post, r0 = post.render.bind(post), cam = g.camera; post.render = (...x) => { const v = window.__vue; if (v && v !== 'r') { const q = A.point(A.s, A.d, 1), P = q.p, k = v[0], hh = k === 'h' ? 38 : k === 'H' ? 160 : 3.2, back = k === 'h' ? 60 : k === 'H' ? 260 : 9, lat = k === 'g' ? 6 : k === 'd' ? -6 : k === 'c' ? 34 : 0; cam.position.set(q.x - P.tx * back - P.tz * lat, q.y + hh, q.z - P.tz * back + P.tx * lat); const L = k === 'g' ? -90 : k === 'd' ? 90 : 0; cam.lookAt(q.x + P.tx * (k === 'h' ? 60 : 40) - P.tz * L, q.y + (k === 'h' || k === 'H' ? 0 : 2.5), q.z + P.tz * (k === 'h' ? 60 : 40) + P.tx * L); cam.updateMatrixWorld(true); } return r0(...x); }; }
  }, [Number(s) * 1000, Number(d), vue, arg('type', 'f1')]);
  for (let k = 0; k < 60; k++) { await page.waitForTimeout(1000); if (await page.evaluate(() => { const A = window.__game.ctx.autoroute; return A.fini() && !A.arbres.occupe && [...A.morceaux.values()].every((m) => m.u.uFk.value >= 1); })) break; }
  await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/${String(n).padStart(2, '0')}-${s}${vue}.jpg`, type: 'jpeg', quality: 86 });
  dit(l, JSON.stringify(await page.evaluate(() => { const g = window.__game, i = g.renderer.info; return { ...g.ctx.autoroute.stats(), y: +g.controls.position.y.toFixed(2), vitesse: g.controls.vehicle?.speed, appels: g.state.benchCalls ?? i.render.calls, tri: i.render.triangles }; })));
}
const PI = arg('pilote', ''); if (PI) for (const s0 of PI.split(',').map(Number)) {
  // le jeu est joué image par image, sans rendu : 60 pas par seconde, quel que soit l'ordinateur
  const r = await page.evaluate(async ([s0, type, duree, sens]) => {
    const g = window.__game, A = g.ctx.autoroute, T = A.T, c = g.controls; window.__vue = 'r'; const car = await A.passage.lancer({ type, s: s0 * 1000, d: sens > 0 ? 1.75 : -T.a(s0 * 1000).ec - 1.75, dh: sens > 0 ? 0 : Math.PI, vF: sens * 40 }); const J = [], dt = 1 / 60; let vm = 0, chocs = 0, dmax = 0, avant = null, sol = 0; void car;
    for (let k = 0; k < duree * 60; k++) {
      const v = c.vehicle; if (!v) return { erreur: 'plus de véhicule', k }; const V = Math.hypot(v.vx, v.vz), o = T.projeter(c.position.x, c.position.z, 205, A.s, {}); if (!o) return { erreur: 'hors de la route', k, s: A.s, p: c.position.toArray() };
      const vise = T.a(o.s + sens * (12 + V * 0.55), {}), dv = sens > 0 ? 1.75 : -vise.ec - 1.75, tx = vise.x - vise.tz * dv, tz = vise.z + vise.tx * dv, cap = Math.atan2(-(tx - c.position.x), -(tz - c.position.z)); let e = cap - v.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
      // rayon devant : on lève le pied
      const p2 = T.a(o.s + sens * (30 + V * 1.6), {}); let da = Math.atan2(p2.tz, p2.tx) - Math.atan2(o.p.tz, o.p.tx); da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da))); const lim = da > 0.02 ? Math.sqrt((30 * (30 + V * 1.6)) / da) : 999; const gaz = V < lim ? 1 : 0, fr = V > lim * 1.04 ? 1 : 0;
      c.setPedals?.(gaz, fr); g.state.pointerLocked = true; g.state.overlayOpen = false; c.setTouchMove?.(0, -Math.max(-1, Math.min(1, e * 6))); c.update(dt); for (const f of g.ctx.updatables) f(dt); await (k % 30 === 29 ? new Promise((r) => setTimeout(r, 0)) : null);
      const w = Math.hypot(c.vehicle?.vx ?? 0, c.vehicle?.vz ?? 0); if (avant != null && avant - w > 3) chocs++; avant = w; vm = Math.max(vm, w); dmax = Math.max(dmax, Math.abs(o.d - (sens > 0 ? 1.75 : -o.p.ec - 1.75))); const h = c.position.y - T.chaussee(o.d, o.p); sol = Math.max(sol, Math.abs(h)); if (k % 120 === 0) J.push([Math.round(o.s), Math.round(w * 3.6), +o.d.toFixed(1), +h.toFixed(2), T.tunnel(o.s) ? 'T' : T.pont(o.s) ? 'P' : '']);
    }
    c.setPedals?.(0, 0); c.setTouchMove?.(0, 0); return { km: +((A.s - s0 * 1000) / 1000).toFixed(2), vmax: Math.round(vm * 3.6), chocs, ecartMax: +dmax.toFixed(1), solMax: +sol.toFixed(2), J };
  }, [s0, arg('type', 'f1'), Number(arg('duree', '30')), a('retour') ? -1 : 1]); dit('pilote', s0, JSON.stringify(r)); await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}/pilote-${s0}.jpg`, type: 'jpeg', quality: 86 });
}
await b.close(); process.exit(0);
