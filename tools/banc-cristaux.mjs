// Photos des modèles des cristaux (client/banc-cristaux.html), sans la montagne :
//   node tools/banc-cristaux.mjs --url=http://localhost:5243 --out=/tmp/x 'vue=four&mineral=1' 'vue=pieces' …
// --jeu : le vrai jeu et son serveur, à Chamonix (boutique à pied, éclat à la jumelle, un four ouvert, un bijou fabriqué et porté)
//   node tools/banc-cristaux.mjs --jeu [--palier=bas|moyen] [--etapes=boutique,eclat,four,bijou,autres,nuit]
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
import fs from 'node:fs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = arg('out', '/tmp/cristaux-photos'), url = arg('url', 'http://localhost:5243'), [w, h] = arg('size', '1100x650').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: process.argv.includes('--tactile') });
p.on('pageerror', (e) => console.log('ERREUR', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300)); });
if (process.argv.includes('--jeu')) { await jeu(); await b.close(); process.exit(0); }
let i = 0;
for (const v of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  await p.goto(`${url}/banc-cristaux.html?${v}`, { waitUntil: 'commit', timeout: 60000 });
  await p.waitForFunction(() => window.pret, null, { timeout: 60000 }).catch(() => console.log('pas prêt :', v));
  const f = `${out}/${arg('nom', 'c')}${i++}.png`;
  await p.screenshot({ path: f }); console.log(f, v, JSON.stringify(await p.evaluate(() => window.pret)));
}
await b.close();

async function jeu() {
  const CYCLE = 600000, base = Math.floor(Date.now() / CYCLE) * CYCLE + Number(arg('phase', '0.3')) * CYCLE, E = arg('etapes', 'boutique,eclat,four,bijou,autres,nuit').split(',');
  await p.addInitScript(([t, q]) => {
    const vrai = Date.now.bind(Date), d0 = vrai(); Date.now = () => t + ((vrai() - d0) % 60000);
    for (const [k, v] of Object.entries({ lyon_quality: q, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_age16: '1' })) localStorage.setItem(k, v);
  }, [base, arg('palier', 'bas')]);
  await p.goto(`${url}/?debug&nocadre&ville=chamonix&meteo=clair&nomatieres${arg('query', '') && `&${arg('query', '')}`}`, { waitUntil: 'commit' });
  await p.fill('input[placeholder="Ton pseudo"]', arg('pseudo', `Banc${Date.now() % 1e6}`), { timeout: 120000 });
  await p.click('#name-go', { noWaitAfter: true, timeout: 120000 });
  await p.waitForFunction(() => window.__game?.ctx?.villeSpawn && window.__game.ctx.carnetCristaux, null, { timeout: 300000 });
  await p.waitForTimeout(6000);
  await p.evaluate(() => {
    const g = window.__game, C = g.ctx; window.W = (ms) => new Promise((r) => setTimeout(r, ms));
    window.__rendre = g.post.render.bind(g.post);
    window.vite = () => { g.post.render = () => {}; }; window.image = async (n = 1) => { g.post.render = window.__rendre; await window.W(300); for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
    window.ici = (x, y, z, yaw, pitch) => { g.controls.teleport(x, y, z); C.setLook(yaw, pitch); };
    window.chez = (x, z, yaw, pitch) => { const [a, b] = C.cristalliere.monde(x, z); window.ici(a, C.cristalliere.dansSalle({ x: a, y: C.cristalliere.sol, z: b }) ? C.cristalliere.sol + 0.05 : C.terrainHeight(a, b) + 0.05, b, C.cristalliere.cap + yaw, pitch); };
    window.vite();
  });
  // page entière (HUD compris) : l'image du jeu y est
  const photo = async (n, k = 3) => { await p.evaluate((q) => window.image(q), k); const f = `${out}/${arg('nom', 'jeu')}-${n}.png`; await p.screenshot({ path: f }); console.log(f, JSON.stringify(await p.evaluate(() => { const r = window.__game.renderer.info.render; const q = [r.calls, r.triangles]; window.vite(); return q; }))); };
  const dire = async (n, f, a) => { const r = await p.evaluate(f, a); console.log(n, JSON.stringify(r)); return r; };
  await dire('fours', () => { const C = window.__game.ctx; return { n: C.cristaux.fours.length, ecart: Math.max(...C.cristaux.fours.map((f) => Math.abs(f.y - C.montagne.H(f.x, f.z)))), sol: C.cristalliere.sol, depart: C.villeSpawn, etat: C.carnetCristaux.etat, motos: C.motoneige?.spots.filter((s) => Math.hypot(s.x - C.cristalliere.porte.x, s.z - C.cristalliere.porte.z) < 9).length }; });
  if (E.includes('boutique')) {
    await p.evaluate(() => window.chez(5.2, 9.5, 0.5, 0.04)); await photo('rue');
    await dire('à pied', async () => { // entrer par la porte, buter contre la vitrine et le mur
      const g = window.__game, S = g.ctx.cristalliere, r = {}; g.state.pointerLocked = true;
      for (const [n, x] of [['porte', 1.7], ['vitrine', -1], ['mur', 2.8]]) { window.chez(x, 4.6, 0, 0); await window.W(300); g.controls.setTouchMove(0.6, 0); await window.W(4000); g.controls.setTouchMove(0, 0); await window.W(200); const q = g.controls.position, l = S.local(q.x, q.z); r[n] = [+l[0].toFixed(2), +l[1].toFixed(2), +(q.y - S.sol).toFixed(2), S.dansSalle(q), !!g.ctx.sousCristalliere]; }
      return r;
    });
    await p.evaluate(() => window.chez(1.6, 1.9, 0.62, -0.04)); await p.waitForTimeout(4000); await photo('salle');
    await p.evaluate(() => window.chez(-0.9, 0.9, -1.35, -0.06)); await photo('etal');
    await p.evaluate(() => window.__game.ctx.cristalliere.ouvrir('pistes')); await p.waitForTimeout(2500); await photo('pistes'); await p.evaluate(() => window.__game.ctx.carnetCristaux.fermerPanneau());
  }
  if (E.includes('eclat')) {
    await dire('éclat', async () => { // de l'autre côté du vide, à la jumelle
      const g = window.__game, C = g.ctx, K = C.cristaux; let best = null;
      for (const f of K.fours) for (const D of [700, 1100, 1600, 2200]) for (const a of [-0.5, 0, 0.5]) { const x = f.x + Math.sin(f.cap + a) * D, z = f.z + Math.cos(f.cap + a) * D, y = C.montagne.H(x, z), c = { x, y: y + 1.6, z }; if (Math.abs(x) > 11000 || Math.abs(z) > 11000 || !K.visible(f, c)) continue; const n = Math.abs(D - 1100) + Math.abs(y - f.y) * 0.3; if (!best || n < best.n) best = { f, x, y, z, n, D }; }
      if (!best) return 'aucun point de vue';
      const dx = best.f.x - best.x, dz = best.f.z - best.z, dy = best.f.y + 1 - best.y - 1.6; window.__vue = best;
      window.ici(best.x, best.y + 0.1, best.z, Math.atan2(-dx, -dz) + 0.03, Math.atan2(dy, Math.hypot(dx, dz)) + 0.01); await window.W(500);
      return { four: best.f.four, d: best.D, y: Math.round(best.y), haut: Math.round(best.f.y) };
    });
    // un éclair sur ~4 s : on fige l'horloge des éclats sur le premier
    const eclair = () => p.evaluate(() => { const e = window.__game.ctx.scene.getObjectByName('eclats-cristaux'), k = ((window.__vue.f.four * 37) % 97) / 97, per = 3.4 + k * 2.2, T = per * (0.1 - k * 7 + 20); e.material.uniforms.uT = { get value() { return T; }, set value(v) { /* figé */ } }; });
    await eclair();
    await photo('paroi');
    await p.evaluate(() => window.__game.ctx.voyage.jumelles(true)); await p.waitForTimeout(300);
    await photo('jumelles', 1);
    await dire('repéré', async () => { const C = window.__game.ctx, f = window.__vue.f, c = C.camera.position; const dx = f.x - c.x, dz = f.z - c.z; C.setLook(Math.atan2(-dx, -dz), Math.atan2(f.y + 1 - c.y, Math.hypot(dx, dz))); await window.W(1500); return { repere: C.cristaux.reperes.has(f.four), marque: (C.mapMarks ?? []).filter((m) => m.emoji === '💎').length }; });
    await eclair(); await photo('repere', 1);
    await p.evaluate(() => window.__game.ctx.voyage.jumelles(false));
  }
  const allerFour = (k) => p.evaluate(async (m) => { const C = window.__game.ctx, K = C.cristaux, f = K.fours.find((q) => q.mineral === m && !K.vides.has(q.four)); window.__f = f; const [x, z] = K.monde(f, 1.7, 2.5); window.ici(x, f.y + 0.05, z, f.cap + 0.62, -0.2); await window.W(1800); return f.four; }, k);
  const loin = () => p.evaluate(async () => { const C = window.__game.ctx, f = window.__f, [x, z] = C.cristaux.monde(f, 5, 9); window.ici(x, f.y + 3, z, f.cap + 0.5, -0.2); C.rideFollow(() => ({ x, y: f.y + 1, z, eye: 1.6 })); await window.W(500); });
  if (E.includes('four')) {
    for (const k of arg('mineraux', '0').split(',').map(Number)) {
      await allerFour(k); await loin(); await photo(`loin${k}`); await p.evaluate(() => window.__game.ctx.rideFollow(null)); await allerFour(k); await photo(`four${k}`);
      await dire('vire', async () => { const g = window.__game, C = g.ctx, f = window.__f, [x, z] = C.cristaux.monde(f, 0, 1.6); window.ici(x, f.y + 0.2, z, f.cap, -0.1); await window.W(1200); const q = g.controls.position; return { y: +(q.y - f.y).toFixed(2), bouge: +Math.hypot(q.x - x, q.z - z).toFixed(2), invite: C.interactables.find((i) => i === f.it).when() }; });
      if (k !== Number(arg('mineraux', '0').split(',')[0])) await p.waitForTimeout(12500);
      await p.evaluate(async () => { window.__f.it.action(); await window.W(600); });
      await photo(`frappe${k}`, 2);
      for (let c = 0; c < 3; c++) {
        await p.evaluate(() => new Promise((ok) => { const K = window.__game.ctx.carnetCristaux, f = () => { const q = K.partie(); if (!q || q.phase !== 'coups') return ok(); if (Math.abs(q.r - 1) < 0.08) { K.agir(); return ok(); } setTimeout(f, 4); }; f(); }));
        if (c === 1) await photo(`coup${k}`, 1);
        await p.waitForTimeout(900);
      }
      await dire('partie', () => window.__game.ctx.carnetCristaux.partie()); await p.waitForTimeout(3200);
      await dire('trouvé', () => window.__game.ctx.carnetCristaux.partie()); await photo(`trouve${k}`);
      await p.evaluate(() => window.__game.ctx.carnetCristaux.fermer()); await p.waitForTimeout(1200);
      await dire('après', () => { const C = window.__game.ctx; return { stock: C.carnetCristaux.etat.stock, vide: C.cristaux.vides.has(window.__f.four), belle: window.__f.belle?.visible, libre: !window.__game.state.overlayOpen }; });
    }
  }
  if (E.includes('bijou')) {
    await p.evaluate(() => { window.chez(0.6, 0.9, -1.2, -0.05); }); await p.waitForTimeout(1500);
    await p.evaluate(() => window.__game.ctx.cristalliere.ouvrir('bijoux')); await p.waitForTimeout(2500); await photo('panneau');
    for (const o of ['carnet', 'vitrine']) { await p.evaluate((q) => document.querySelector(`.crx-panneau [data-o=${q}]`).click(), o); await photo(o); }
    await p.evaluate(() => document.querySelector('.crx-panneau [data-o=bijoux]').click());
    const f = p.locator('.crx-piece .or').first();
    if (await f.count()) { await f.click({ noWaitAfter: true }); await p.waitForTimeout(1800); await photo('fabrique'); await p.waitForTimeout(5200); await photo('regard1'); await p.waitForTimeout(8000); }
    await p.evaluate(() => window.__game.ctx.carnetCristaux.fermerPanneau());
    await dire('portés', () => { const C = window.__game.ctx; return { bj: C.carnetCristaux.etat.bj, corps: C.bijouxPortes, miroir: !!C.miroir }; });
    // toute la parure, pour la photo (rien au serveur)
    await p.evaluate(async () => { const C = window.__game.ctx; C.selfBodyLoad?.(); C.porterBijoux(31); await window.W(3000); C.carnetCristaux.seRegarder(); await window.W(1100); }); await photo('parure1', 2); await p.waitForTimeout(2500); await photo('parure2', 2); await p.waitForTimeout(9000);
    await dire('retour', () => { const g = window.__game; return { miroir: !!g.ctx.miroir, ouvert: g.state.overlayOpen, pos: g.controls.position }; });
    await p.evaluate(() => { const C = window.__game.ctx, [x, z] = C.cristalliere.monde(2, 9); window.ici(x, C.terrainHeight(x, z) + 0.05, z, 0.4, -1.1); }); await photo('pieds');
    await p.evaluate(() => { const C = window.__game.ctx, y = window.__game.controls.yaw, q = window.__game.controls.position; C.setLook(y, -0.1); const d = (a, b, h) => [q.x - Math.sin(y) * a + Math.cos(y) * b, q.y + h, q.z - Math.cos(y) * a - Math.sin(y) * b]; C.armsHold = { l: d(0.42, -0.12, 1.4), r: d(0.42, 0.14, 1.4), axe: [Math.cos(y), 0, -Math.sin(y)] }; }); await p.waitForTimeout(500); await photo('poignets'); await p.evaluate(() => { window.__game.ctx.armsHold = null; });
  }
  if (E.includes('autres')) {
    await dire('autre joueur', async () => {
      const g = window.__game, C = g.ctx, net = await import('/src/net.js'), [x, z] = C.cristalliere.monde(1, 7.5), y = C.terrainHeight(x, z);
      net.inject({ t: 'pjoin', id: 990, name: 'Fenotte', p: [x, y, z], ry: 0, bj: 0 }); net.inject({ t: 'pjoin', id: 991, name: 'Gnafron', p: [x, y, z], ry: 0, bj: 31, so: 3 });
      const O = [[990, 0.9, 0.3], [991, -0.7, Math.PI + 0.35]]; clearInterval(window.__faux);
      window.__faux = setInterval(() => net.inject({ t: 'states', s: O.map(([id, d, r]) => [id, +(x + d).toFixed(2), +y.toFixed(2), +(z + 0.2).toFixed(2), C.cristalliere.cap + r, 0, 100]) }), 90);
      await window.W(6000); net.inject({ t: 'soie', id: 990, bj: 31 }); await window.W(1500);
      const [a, b] = C.cristalliere.monde(1.1, 11); window.ici(a, C.terrainHeight(a, b) + 0.05, b, C.cristalliere.cap, -0.05);
      return O.map(([id]) => !!g.remotes?.has?.(id));
    }); await photo('autres'); await p.evaluate(() => clearInterval(window.__faux));
  }
  if (E.includes('nuit')) { await p.evaluate(async () => { globalThis.__forcePhase = 0.8; window.chez(4.6, 9, 0.45, 0.04); await window.W(1500); }); await photo('nuit', 4); }
}
