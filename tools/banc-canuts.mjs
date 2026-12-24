// Banc des canuts : planche des soies et du foulard (page vide), sans le jeu.
// --quoi=ville : le vrai jeu et son serveur (entrer à pied, tisser jusqu'au foulard, la nuit) ; vraie carte.
// --quoi=atelier : la salle, la façade et une partie de tissage, sur un faux ctx (pas de ville).
//   node tools/banc-canuts.mjs [--quoi=soies|atelier|jeu|ville] [--url=http://localhost:5173] [--out=/tmp/canuts-img]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const pw = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/canuts-img'), URL_JEU = arg('url', 'http://localhost:5173');
fs.mkdirSync(OUT, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('pageerror', (e) => console.log('ERREUR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)));
await page.addInitScript((r) => { window.__racine = r; try { localStorage.setItem('lyon_lang', 'fr'); } catch { /* */ } }, path.resolve(new URL('..', import.meta.url).pathname));
const QUOI = arg('quoi', 'soies');
if (QUOI === 'ville') { await ville(); await browser.close(); process.exit(0); }
await page.goto(`${URL_JEU}/labo.html`);
if (QUOI !== 'soies') { await atelier(); await browser.close(); process.exit(0); }
const img = await page.evaluate(async () => {
  const src = await (await fetch('/src/world/soie.js')).text();
  const THREE = await import(src.match(/from "([^"]*three[^"]*)"/)[1]);
  const S = await import('/src/world/soie.js'), A = await import('/src/world/avatars.js'), H = await import('/src/world/human.js');
  localStorage.setItem('lyon_quality', 'moyen');
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const L = 380, hh = 420; r.setSize(L, hh); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9aa7b0);
  scene.add(new THREE.HemisphereLight(0xcfe0f0, 0x766d60, 1.4)); const d = new THREE.DirectionalLight(0xfff0d8, 2); d.position.set(-2, 4, -3); scene.add(d);
  const cam = new THREE.PerspectiveCamera(28, L / hh, 0.05, 50);
  const c = document.createElement('canvas'); c.width = L * 5; c.height = hh * 2 + 200; const g = c.getContext('2d');
  const noms = ['military_male_02', 'military_female_01', 'male_adult_05', 'female_adult_03', null];
  for (let i = 0; i < 5; i++) {
    g.fillStyle = g.createPattern(S.toile(i + 1), 'repeat'); g.save(); g.translate(i * L, 0); g.scale(0.5, 0.5); g.fillRect(0, 0, L * 2 - 8, 392); g.restore();
    const h = noms[i] ? await A.buildAvatar(noms[i]) : H.buildHuman({ shirt: 0x4a6f8a, pants: 0x333a44 });
    scene.add(h.group);
    for (let k = 0; k < 40; k++) h.animate(k / 30, 0);
    const f = S.mettreFoulard(h, i + 1);
    if (!f) console.error('foulard non posé', noms[i]);
    for (let k = 0; k < 10; k++) h.animate(1.4 + k / 30, 0);
    for (const [j, a] of [[0, 0.35], [1, 2.6]]) {
      cam.position.set(Math.sin(a) * 1.5, 1.5, -Math.cos(a) * 1.5); cam.lookAt(0, 1.38, 0);
      r.render(scene, cam); g.drawImage(r.domElement, i * L, 200 + j * hh, L, hh);
    }
    scene.remove(h.group);
  }
  return c.toDataURL('image/jpeg', 0.88);
});
fs.writeFileSync(`${OUT}/soies.jpg`, Buffer.from(img.split(',')[1], 'base64'));
console.log('soies.jpg');
await browser.close();

// L'atelier seul : vrai code (canutAtelier.js, tissage.js), faux jeu autour
async function atelier() {
  const [W, H] = arg('size', '1100x620').split('x').map(Number);
  await page.setViewportSize({ width: W, height: H });
  await page.evaluate(async ({ W, H, bas }) => {
    localStorage.setItem('lyon_quality', bas ? 'bas' : 'moyen');
    document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
    const src = await (await fetch('/src/world/soie.js')).text();
    const THREE = await import(src.match(/from "([^"]*three[^"]*)"/)[1]);
    const C = await import('/src/world/canutAtelier.js'), T = await import('/src/ui/tissage.js');
    const V = await import('/src/world/visages.js').catch(() => null);
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xa9bdd0);
    const hemi = new THREE.HemisphereLight(0xcfe0f0, 0x766d60, 1.1), sun = new THREE.DirectionalLight(0xfff0d8, 2); sun.position.set(-3, 5, 6); scene.add(hemi, sun);
    const cam = new THREE.PerspectiveCamera(72, W / H, 0.05, 200); cam.rotation.order = 'YXZ';
    const pos = new THREE.Vector3(139, 100, -2101), regard = [0, 0];
    let suivi = null;
    const pts = [[133.2, -2110.4], [150.4, -2109.6], [150.9, -2122.4], [133.7, -2123.2]];
    const ctx = window.ctx = { scene, colliders: [], interactables: [], pois: [], updatables: [], abortRides: [], env: { night: 0 }, detail: bas ? 'bas' : 'moyen', terrainHeight: () => 100, playerPos: () => pos, canutRdc: { pts, sol: 100, haut: 104.12, teinte: 0xe3cf9f },
      rideFollow: (f) => { suivi = f; }, setLook: (y, p) => { regard[0] = y; regard[1] = p; }, rideTick: (x, y, z) => pos.set(x, y, z) };
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(80, 40).rotateX(-Math.PI / 2).translate(140, 99.98, -2090), new THREE.MeshLambertMaterial({ color: 0x8b8780 })); scene.add(sol);
    for (let i = 0; i < 1; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(17.2, 10.2, 12.6).translate(142, 109.22, -2116.4), new THREE.MeshLambertMaterial({ color: 0xe3cf9f })); m.rotation.y = 0; scene.add(m); }
    ctx.canut = C.buildAtelierCanut(ctx, { notify: (t) => console.info('TOAST', t) });
    // un faux serveur
    const etat = window.serveur = { cm: 0, soie: 0, top: [{ name: 'Polo', cm: 2310 }, { name: 'Fenotte69', cm: 940 }, { name: 'Gnafron', cm: 160 }], envois: [] };
    const R = await import('/@fs' + window.__racine + '/shared/canuts.js');
    const apiFetch = async (u, o) => { const b = o?.body ? JSON.parse(o.body) : null; let palier = 0, xpGain = 0; if (/tisser/.test(u)) { etat.envois.push(b); const a = etat.cm; etat.cm += R.valider(b.n, b.q, 60000); if (R.gagnees(etat.cm) > R.gagnees(a)) { palier = R.gagnees(etat.cm); etat.soie = palier; } xpGain = 12; } if (/foulard/.test(u)) etat.soie = b.soie; return { cm: etat.cm, soie: etat.soie, top: etat.top, palier, xpGain, xp: 100 }; };
    window.tissage = T.createTissage(ctx, { apiFetch, notify: (t) => console.info('TOAST', t), setXp: () => {} });
    const hc = new THREE.Color(0xa9bdd0), hn = new THREE.Color(0x141c2c);
    let last = performance.now(); window.images = 0;
    const tour = () => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; const e = ctx.env.night; scene.background.copy(hc).lerp(hn, e); hemi.intensity = 1.1 - 0.85 * e; sun.intensity = 2 - 1.8 * e; for (const f of ctx.updatables) f(dt); let y = 1.62; if (suivi) { const p = suivi(); pos.set(p.x, p.y, p.z); y = p.eye; } cam.position.set(pos.x, pos.y + y, pos.z); cam.rotation.set(regard[1], regard[0], 0); r.render(scene, cam); window.images++; window.appels = [r.info.render.calls, r.info.render.triangles]; window.__t = requestAnimationFrame(tour); };
    tour();
    window.vue = (x, z, yaw, pitch, nuit = 0) => { pos.set(x, 100, z); regard[0] = yaw; regard[1] = pitch; ctx.env.night = nuit; };
  }, { W, H, bas: !process.argv.includes('--moyen') });
  const photo = async (n) => { await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 86 }); console.log(n, JSON.stringify(await page.evaluate(() => [window.appels, ctx.canut.triangles]))); };
  await page.waitForTimeout(6000); // l'avatar arrive
  if (QUOI === 'atelier') {
    for (const [n, ...v] of [['rue', 140.5, -2099.6, 0, 0.16], ['porte', 135.4, -2106.2, -0.35, 0.02], ['salle', 136.5, -2111.4, -1.12, 0.02], ['metiers', 137.6, -2111.4, -1.35, 0.08], ['fond', 138.4, -2114.9, 0.75, -0.06], ['dos', 143.4, -2115.7, 2.9, 0.1], ['ouest', 139, -2113.6, 1.57, 0], ['nuit', 136.5, -2111.4, -1.12, 0.02, 1], ['ruenuit', 140.5, -2099.6, 0, 0.16, 1]]) {
      if (arg('vues', '') && !arg('vues', '').split(',').includes(n)) continue;
      await page.evaluate((q) => window.vue(...q), v); await page.waitForTimeout(900); await photo(n);
    }
    return;
  }
  // une partie : leçon, puis un joueur qui tient le rythme
  await page.evaluate(() => { window.vue(139, -2111.4, 0, 0); ctx.canut.tisser(); });
  await page.waitForTimeout(700); await photo('jeu-debut');
  const jouer = (sec, ecart = 0.03) => page.evaluate(({ sec, ecart }) => new Promise((ok) => { const fin = performance.now() + sec * 1000, G = [0, 1, 2, 1]; let dernier = -1; const f = () => { const p = ctx.canut.partie(); if (!p || performance.now() > fin) return ok(p); if (p.dans < ecart || p.attend) ctx.canut.jouer(G[p.prochain]); setTimeout(f, 12); }; f(); }), { sec, ecart });
  console.log('leçon', JSON.stringify(await jouer(9))); await photo('jeu-rythme');
  console.log('60 s', JSON.stringify(await jouer(Number(arg('duree', '40'))))); await photo('jeu-suite');
  for (let i = 0; i < 60 && !(await page.evaluate(() => !!document.querySelector('.ts-gain.on'))); i++) await jouer(1);
  await page.waitForTimeout(700); await photo('jeu-gain');
  console.log('serveur', JSON.stringify(await page.evaluate(() => [serveur.cm, serveur.envois])));
  await page.evaluate(() => ctx.canut.lever()); await page.waitForTimeout(400);
  await page.evaluate(() => { serveur.cm = 1200; return window.tissage.lire(); }); await page.evaluate(() => ctx.canut.casier()); await page.waitForTimeout(400); await photo('jeu-casier');
}

async function ville() {
  const CYCLE = 600000, base = Math.floor(Date.now() / CYCLE) * CYCLE + 0.3 * CYCLE;
  await page.setViewportSize({ width: 800, height: 450 });
  await page.addInitScript(([t, p]) => {
    const d0 = Date.now(), vrai = Date.now.bind(Date); Date.now = () => t + (vrai() - d0) % 60000;
    for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_age16: '1' })) localStorage.setItem(k, v);
  }, [base, arg('palier', 'bas')]);
  await page.goto(`${URL_JEU}/?debug&meteo=clair&noloin&nomatieres`);
  await page.fill('input[placeholder="Ton pseudo"]', `Banc${Math.floor(performance.now()) % 1e6}`);
  await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
  await page.waitForFunction(() => window.__game?.ctx?.canut && window.__game.ctx.worldBound, null, { timeout: 400000 });
  await page.waitForTimeout(9000);
  const photo = async (n) => { const [img, i] = await page.evaluate(() => new Promise((ok) => { const g = window.__game; g.post.render = window.__rendre; setTimeout(() => { const r = g.renderer; g.post.render(); ok([r.domElement.toDataURL('image/jpeg', 0.88), g.state.benchCalls ?? r.info.render.calls]); }, 2500); })); fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(img.split(',')[1], 'base64')); console.log(n, i); };
  await page.evaluate(() => { const g = window.__game; window.__rendre = g.post.render.bind(g.post); window.W = (ms) => new Promise((r) => setTimeout(r, ms));
    window.voir = (u, w, yaw, pitch, haut = 0.1) => { const [x, z] = g.ctx.canut.monde(u, w); g.controls.teleport(x, (w > -0.6 ? g.ctx.canut.sol : g.ctx.terrainHeight(x, z)) + haut, z); g.ctx.setLook(yaw, pitch); }; });
  console.log('atelier', JSON.stringify(await page.evaluate(() => { const c = window.__game.ctx; return { pois: c.pois.find((p) => p.id === 'atelier-canuts'), sol: c.canut.sol, rue: c.terrainHeight(...c.canut.monde(3.5, -3)), ateliers: c.ateliersCanuts && { fenetres: c.ateliersCanuts.fenetres, n: c.ateliersCanuts.ateliers.length } }; })));
  await page.evaluate(() => window.voir(6.5, -9, 0, 0.16)); await photo('ville-rue');
  // entrer à pied par la porte ; et buter contre le mur d'à côté
  console.log('à pied', JSON.stringify(await page.evaluate(async () => {
    const g = window.__game, A = g.ctx.canut, r = {}; g.post.render = () => {};
    for (const [n, u] of [['porte', 3.55], ['fenetre', 1.5], ['cochere', 12.7]]) {
      window.voir(u, -2.4, A.place.cap, 0); await window.W(300);
      g.controls.setTouchMove(0.5, 0); await window.W(2600); g.controls.setTouchMove(0, 0); await window.W(200);
      const p = g.controls.position, l = A.local(p.x, p.z); r[n] = [+l[0].toFixed(2), +l[1].toFixed(2), +(p.y - A.sol).toFixed(2), A.dansSalle(p)];
    }
    return r;
  })));
  await page.evaluate(() => window.voir(2.2, 1.0, -1.12, 0.02)); await photo('ville-salle');
  // tisser pour de vrai, jusqu'au premier foulard
  console.log('tisser', JSON.stringify(await page.evaluate(async () => {
    const g = window.__game, A = g.ctx.canut, G = [0, 1, 2, 1]; g.post.render = () => {};
    const [x, z] = A.monde(5.0, 1.1); g.controls.teleport(x, A.sol + 0.05, z); await window.W(600);
    const it = A.points.metier, pres = Math.hypot(it.x - x, it.z - z) < it.r && it.when(); it.action(); await window.W(500);
    const t0 = performance.now(); let fini = null;
    while (performance.now() - t0 < 110000) { const p = A.partie(); if (!p) break; if (p.dans < 0.03 || p.attend) A.jouer(G[p.prochain]); if (document.querySelector('.ts-gain.on')) { fini = Math.round((performance.now() - t0) / 1000); break; } await window.W(10); }
    return { pres, fini, partie: A.partie() };
  })));
  await page.evaluate(() => { window.__game.post.render = window.__rendre; }); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/ville-gain.jpg`, type: 'jpeg', quality: 86 });
  console.log('debout', JSON.stringify(await page.evaluate(async () => { const g = window.__game, A = g.ctx.canut; A.lever(); await window.W(900); const p = g.controls.position, l = A.local(p.x, p.z); return { ou: l.map((v) => +v.toFixed(2)), y: +(p.y - A.sol).toFixed(2), soie: g.ctx.soiePortee, engin: g.state.engin, libre: !g.state.overlayOpen }; })));
  // la nuit : la façade, puis l'atelier de quartier le plus proche
  await page.evaluate(() => { globalThis.__forcePhase = 0.72; window.voir(6.5, -9, 0, 0.16); }); await page.waitForTimeout(3000); await photo('ville-nuit');
  await page.evaluate(() => { const c = window.__game.ctx, L = c.ateliersCanuts?.ateliers ?? [], p = c.canut.monde(5, -5), a = [...L].sort((q, r) => Math.hypot(q.x - p[0], q.z - p[1]) - Math.hypot(r.x - p[0], r.z - p[1]))[0]; if (!a) return; let best = null; for (let k = 0; k < 24; k++) for (const d of [13, 17]) { const x = a.x + Math.cos(k * Math.PI / 12) * d, z = a.z + Math.sin(k * Math.PI / 12) * d; if (c.colliders.nearby(x, z, 1.5).some((q) => q.maxY > c.terrainHeight(x, z) + 1)) continue; if (c.wallFlat) { let ok = true; const W = c.wallFlat; for (let i = 0; i + 5 < W.length && ok; i += 6) { const f = (ax, az, bx, bz, px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax); if (Math.hypot(W[i] - x, W[i + 1] - z) > 60) continue; const ex = a.x + (x - a.x) * 0.06, ez = a.z + (z - a.z) * 0.06; if (f(x, z, ex, ez, W[i], W[i + 1]) * f(x, z, ex, ez, W[i + 2], W[i + 3]) < 0 && f(W[i], W[i + 1], W[i + 2], W[i + 3], x, z) * f(W[i], W[i + 1], W[i + 2], W[i + 3], ex, ez) < 0) ok = false; } if (!ok) continue; } best ??= [x, z]; } best ??= [a.x + 14, a.z]; const y = c.terrainHeight(...best); window.__game.controls.teleport(best[0], y + 0.1, best[1]); c.setLook(Math.atan2(-(a.x - best[0]), -(a.z - best[1])), Math.atan2(a.y - y - 1.6, Math.hypot(a.x - best[0], a.z - best[1])) * 0.75); });
  await page.waitForTimeout(3000); await photo('ville-fenetres');
  console.log('son du voisin', await page.evaluate(() => window.__game.ctx.ateliersCanuts?.volume));
}
