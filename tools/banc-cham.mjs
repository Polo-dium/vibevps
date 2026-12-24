#!/usr/bin/env node
// BANC DE CHAMONIX (23/12/2026) : une seule page, beaucoup de vues — aiguille
// du Midi, musée, wingsuit, saisons. Pas fixe de 50 ms, aucun rendu entre deux
// prises. Serveur + Vite requis (voir banc-photos.mjs) :
//   node tools/banc-cham.mjs --url=http://localhost:5173 --out=/tmp/x
//     [--saison=ete] [--palier=moyen] [--vues=loin,terrasse,…] [--phase=0.3] [--ecran]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const URL0 = arg('url', 'http://localhost:5173'), OUT = arg('out', '/tmp/banc-cham'), PALIER = arg('palier', 'moyen');
const [W, H] = arg('size', '1100x620').split('x').map(Number);
// chaque vue : code joué dans la page (g = window.__game, c = ctx, cam(x, y, z, cap, tangage) = caméra libre, pas(n) = n images sans rendu)
const VUES = {
  bourg: 'const s = c.villeSpawn; g.controls.setRideFollow(null); g.controls.teleport(s.x, s.y, s.z, s.ry); g.controls.setLook(s.ry, 0.16);',
  loin: 'cam(1500, H(1500, 900) + 60, 900, Math.PI + 0.02, 0.34);', // l'aiguille vue du dessus de Chamonix
  vallee: 'cam(600, H(600, -2600) + 420, -2600, Math.PI + 0.25, -0.12);',
  aval: 'cam(2600, H(2600, -1500) + 260, -1500, 2.2, -0.1);',
  alpage: 'cam(-1451, H(-1451, -1532) + 1.7, -1532, -2.2, -0.05);',
  foret: 'cam(-886, H(-886, -706) + 1.7, -706, 0.3, -0.1);',
  pre: 'const v = c.montagne.prairie?.vaches ?? []; const o = v.find((e) => !e.broute) ?? { x: -1451, z: -1532 }; cam(o.x + 5, H(o.x + 5, o.z + 7) + 1.5, o.z + 7, Math.atan2(5, 7), -0.08);',
  massif: 'cam(620, 4020, 4350, Math.PI + 0.86, -0.27);',
  nord: 'cam(1340, 3830, 4820, Math.PI - 0.16, -0.12);', // la gare et les deux pitons, de face
  ouest: 'cam(1255, 3835, 5000, -1.62, -0.1);',
  est: 'cam(1500, 3850, 4940, 1.95, -0.2);',
  sud: 'cam(1400, 3862, 5125, 0.02, -0.22);',
  dessus: 'cam(1374, 3985, 4975, 0, -1.5);',
  quai: 'pose(1362.5, 3777.05, 4942.6, 0, 0.12);',
  terrasseSud: 'pose(1356, 3777.05, 4953, -2.5, 0.08);',
  passerelle: 'pose(1368.6, 3777.05, 4966, -2.7, 0.06);',
  galerie: 'const A = c.aiguille; pose(A.portail.x + 0.9, 3777.05, A.portail.z + 1.9, -2.7, 0);',
  balcon: 'const A = c.aiguille; pose(1396, 3777.05, 4988, -1.9, -0.05);',
  sortieski: 'const s = c.aiguille.sortieSki; pose(s.x, s.y + 0.05, s.z, -1.9, -0.12);',
  terrasse: 'const t = c.aiguille.terrasse; pose(t.x, t.y, t.z, t.ry + 0.55, -0.06);',
  terrasseMB: 'pose(1396, 3842.05, 5016.5, 2.75, 0.02);', // vers le Mont Blanc
  portillon: 'pose(1383, 3842.05, 5010.5, 1.36, -0.12);',
  fleche: 'pose(1382, 3842.05, 5017, -0.75, 0.75);',
  verre: 'pose(1392.2, 3842.05, 5018.5, 2.95, -0.55);',
  table: 'const m = c.aiguille.groupe.children.find((o) => o.name === "aiguille-orientation").position; pose(m.x + 0.9, 3842.05, m.z + 0.9, 0.785, -0.75);',
  musee1: 'pose(1350.2, 3777.05, 4941.6, 1.85, -0.06);',
  musee2: 'pose(1336.6, 3777.05, 4947.6, -1.3, -0.08);',
  musee3: 'pose(1341.3, 3777.05, 4948.2, 3.14, 0.02);', // un panneau de face
  musee4: 'pose(1345.2, 3777.05, 4945.9, 2.7, -0.55);', // vitrine du matériel
  musee5: 'pose(1340.9, 3777.05, 4943.2, 1.0, -0.42);', // le massif en miniature
  musee6: 'pose(1347.0, 3777.05, 4943.4, -0.75, -0.5);', // vitrine du cristallier
  valleeT: 'pose(1343, 3777.05, 4931.5, 0.35, -0.32);', // terrasse de la vallée
  aile1: 'await vol(1.1, {}, 0);',
  aile2: 'await vol(6, {}, 0.5);',
  aile3: 'await vol(14, { strafe: 0.55 }, -0.35);',
  aile4: 'await vol(30, { strafe: 0.12, fwd: 0.3 }, 0);',
  ailecasque: 'c.wingsuit.etat.vue = "casque"; await vol(9, {}, 0); ',
  voile: 'c.wingsuit.etat.vue = "dos"; await vol(20, {}, 0); c.wingsuit.ouvrir(); pas(70); g.controls.setLook(g.controls.yaw, 0.25);',
  autre: `const n = g.net, x = 1350, y = 3810, z = 5003; cam(x + 4.2, y + 1.6, z + 3.2, 0.95, -0.3);
    n.inject({ t: 'pjoin', id: 'w1', name: 'Volante', p: [x, y, z], ry: 0, bot: 1 });
    for (let k = 0; k < 60; k++) { n.inject({ t: 'states', s: [['w1', x, y, z, 1.36, 0, 0, 1.36, 0, -0.2, 0.35, 0, 0, 0, 0, 0, 256, 0, 0]] }); pas(3); if (k % 6 === 0) await W(500); }`,
  // --- gares et trains (garesCham.js, trainVoyage.js)
  gare: 'const G = c.garesCham, v = G.vM; voir(P(v, -40, -5.2, 2.4), P(v, 10, -3, 1.4));',
  gareair: 'const v = c.garesCham.vM; voir(P(v, -70, 22, 24), P(v, 5, -4, 0));',
  garequai: 'const q = c.garesCham.quai; pose(q.x, q.y, q.z, q.ry + 2.3, 0.02);',
  bouche: 'const v = c.garesCham.vM, D = c.garesCham.D; voir(P(v, D - 34, 5, 4), P(v, D, 0, 3));',
  tube: 'c.selfBodyLoad?.(); c.garesCham.liaison.arriver({ v: 28, phase: 0.3 }); pas(12); regard(-0.45, 0);',
  val1: 'arrive(2620); regard(-0.75, 0.04);',
  val2: 'arrive(1700); regard(-1.1, 0.08);',
  val3: 'arrive(700); regard(-0.35, 0.02);',
  terminus: 'arrive(1); pas(120); regard(-1.2, 0);',
  descendu: 'arrive(0.5); pas(60); c.garesCham.train.T.descendre(); pas(3);',
  mtvbas: 'const M = c.garesCham.montenvers, v = M.voie; voir(P(v, -24, 7.5, 3), P(v, 6, 1, 1.5));',
  mtv1: 'monte(900); regard(0.8, -0.1);',
  mtv2: 'monte(2230); regard(0.7, 0);', // tunnel
  mtv3: 'monte(3560); regard(0.95, -0.05);',
  mtv4: 'monte(4600); regard(0.6, 0.02);',
  mtvavant: 'monte(1700); regard(0.02, -0.05);',
  viaduc: 'const v = c.garesCham.montenvers.voie; voir(P(v, 4200, -95, 22), P(v, 4270, 0, 0));',
  tetemtv: 'const v = c.garesCham.montenvers.voie; voir(P(v, 2030, -5, 4), P(v, 2062, 0, 3));',
  mtvhaut: 'const M = c.garesCham.montenvers, v = M.voie; voir(P(v, M.dH - 40, M.cH * 24, 12), P(v, M.dH + 4, M.cH * 5, 1));',
  mtvterrasse: 'const t = c.garesCham.montenvers.terrasse; pose(t.x, t.y, t.z, t.ry - 0.35, -0.12);',
  mtvquai: 'const M = c.garesCham.montenvers; pose(...P(M.voie, M.dH - 22, M.cH * 6, 0.65), Math.PI + 0.1, 0);',
};
const choix = (arg('vues', '') || Object.keys(VUES).join(',')).split(',');
async function pw() { try { return await import('playwright'); } catch { return import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); } }
const { chromium } = await pw();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: process.argv.includes('--tactile') });
  page.on('pageerror', (e) => console.log('erreur de la page :', e.message));
  page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' && /shader|WebGL|THREE/i.test(t)) || (m.type() === 'warning' && /\[[a-zà-ÿ ]+\]/i.test(t))) console.log(m.type(), t.slice(0, 900)); });
  const t0 = Math.floor(Date.now() / 6e5) * 6e5 + Number(arg('phase', '0.3')) * 6e5;
  await page.addInitScript(([t, p]) => {
    Date.now = () => t;
    localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
    let seed = 1234567;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const raf = window.requestAnimationFrame.bind(window);
    let time = 60000;
    window.requestAnimationFrame = (cb) => {
      if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
      performance.now = () => time;
      window.bancStep = () => cb(time += 50);
      return 0;
    };
  }, [t0, PALIER]);
  const d0 = Date.now();
  await page.goto(`${URL0}/?debug&nocadre&ville=${arg('ville', 'chamonix')}&meteo=${arg('meteo', 'clair')}${arg('saison', '') ? '&saison=' + arg('saison', '') : ''}`);
  await page.fill('input[placeholder="Ton pseudo"]', `Banc${d0 % 1e6}`);
  await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
  await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound && window.bancStep, null, { timeout: 300000 });
  console.log('monde prêt en', Date.now() - d0, 'ms');
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__game.state.tournage = true; });
  const stats = {};
  for (const nom of choix) {
    if (!VUES[nom]) { console.log('vue inconnue', nom); continue; }
    const r = await page.evaluate(async ([code]) => {
      const g = window.__game, c = g.ctx, HH = c.montagne.H, W = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const rendu = g.post.render;
      const pas = (n) => { g.post.render = () => {}; try { for (let i = 0; i < n; i++) window.bancStep(); } finally { g.post.render = rendu; } };
      const cam = (x, y, z, cap, t) => { c.hideSelfBody = true; g.controls.setRideFollow(() => ({ x, y: y - 1.62, z })); g.controls.teleport(x, y - 1.62, z, cap); g.controls.setLook(cap, t); };
      const pose = (x, y, z, cap, t) => { c.hideSelfBody = false; g.controls.setRideFollow(null); g.controls.teleport(x, y, z, cap); g.controls.setLook(cap, t); };
      const axes = c.moveAxes;
      const vol = async (s, cmd, reg) => {
        const t = c.aiguille.terrasse; for (const a of c.abortRides) a(); pose(t.x, t.y, t.z, t.ry, 0); pas(2);
        c.selfBodyLoad(); if (!window.__corps) { window.__corps = 1; await W(9000); }
        c.wingsuit.sauter({ x: c.aiguille.C.x - Math.sin(c.aiguille.CAP_SAUT) * 14.9, y: 3842.2, z: c.aiguille.C.z - Math.cos(c.aiguille.CAP_SAUT) * 14.9, yaw: c.aiguille.CAP_SAUT });
        c.moveAxes = () => ({ fwd: 0, strafe: 0, ...cmd });
        pas(Math.round(s * 20)); g.controls.setLook(g.controls.yaw + reg, 0); pas(1);
      };
      // point le long d'une voie, regard d'un point vers un autre, voyage en train posé à une abscisse
      const P = (v, d, e, h) => { const [ax, az] = v.at(d - 3), [bx, bz] = v.at(d + 3), l = Math.hypot(bx - ax, bz - az), [x, z] = v.at(d); return [x - ((bz - az) / l) * e, v.y(d) + h, z + ((bx - ax) / l) * e]; };
      const voir = (a, b) => cam(...a, Math.atan2(a[0] - b[0], a[2] - b[2]), Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])));
      const regard = (l, t) => { g.controls.setLook(c.trainVoyage.yaw + l, t); pas(1); };
      const arrive = (d) => { c.garesCham.liaison.arriver({ v: 26 }); const T = c.trainVoyage; T.d = d; T.v = d < 5 ? 0.5 : 24; pas(3); };
      const monte = (d) => { c.garesCham.montenvers.monter(true); const T = c.trainVoyage; T.attente = 0; T.d = d; T.v = 20; pas(3); };
      if (c.trainVoyage) { const T = c.trainVoyage; T.abandon?.(); c.garesCham.train.debarquer(); }
      if (!/vol\(/.test(code) && c.wingsuit?.vole) for (const a of c.abortRides) a();
      await new (Object.getPrototypeOf(async () => {}).constructor)('g', 'c', 'H', 'cam', 'pose', 'pas', 'vol', 'W', 'P', 'voir', 'regard', 'arrive', 'monte', code)(g, c, HH, cam, pose, pas, vol, W, P, voir, regard, arrive, monte);
      pas(8); await W(250); pas(4);
      const i = g.renderer.info; i.autoReset = false; i.reset();
      window.bancStep();
      const url = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
      const o = { appels: i.render.calls, triangles: i.render.triangles, pos: g.controls.position.toArray().map((v) => +v.toFixed(1)), W: c.wingsuit?.vole ? { v: Math.round(c.wingsuit.etat.M.v * 3.6), y: Math.round(c.wingsuit.etat.M.y) } : undefined };
      i.autoReset = true;
      c.moveAxes = axes;
      return { url, o };
    }, [VUES[nom]]).catch((e) => ({ err: e.message }));
    if (r.err) { console.log('✗', nom, r.err.slice(0, 400)); continue; }
    fs.writeFileSync(path.join(OUT, nom + '.jpg'), Buffer.from(r.url.split(',')[1], 'base64'));
    if (process.argv.includes('--ecran')) await page.screenshot({ path: path.join(OUT, nom + '-ecran.png') });
    stats[nom] = r.o;
    console.log('·', nom, JSON.stringify(r.o));
  }
  if (arg('eval', '')) console.log('eval', JSON.stringify(await page.evaluate(fs.readFileSync(arg('eval', ''), 'utf8')), null, 1));
  fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 1));
} finally { await browser.close(); }
