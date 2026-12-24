#!/usr/bin/env node
// BANC DU GUIDAGE LASER : trois joueurs sur un vrai serveur. Le joueur du navigateur pose
// un laser aux jumelles, puis prend le Rafale et largue sur celui d'un allié ; un gone d'un
// autre crew se tient dessous. Relève messages, écart à l'impact, XP ; photographie l'écran.
// (la page doit garder les noms de fonctions : serveur Vite, ou `vite build --minify false`)
//   node tools/banc-laser.mjs [--url=http://localhost:3070] [--palier=bas] [--out=/tmp/banc-laser] [--tactile]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process'; import { createRequire } from 'node:module';
const { WebSocket } = createRequire(new URL('../server/package.json', import.meta.url))('ws');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const URL0 = arg('url', 'http://localhost:3070'), OUT = arg('out', '/tmp/banc-laser'), TACTILE = process.argv.includes('--tactile'), W = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const api = (chemin, corps, token) => fetch(`${URL0}/api${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: corps && JSON.stringify(corps) }).then((r) => r.json());
const N = Date.now() % 1e5;
async function gone(nom, crew, p) { // joueur sans navigateur
  const { token } = await api('/register', { name: `${nom}${N}` }); const c = await api('/me/crew', { crew }, token);
  const ws = new WebSocket(`${URL0.replace('http', 'ws')}/ws`), j = { nom, recus: [], ws, token, crew: c };
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'hello') j.id = m.id; if (['laser', 'laserFin', 'laserVu', 'largue', 'explosion', 'death'].includes(m.t)) j.recus.push(m); });
  await new Promise((r) => ws.on('open', r)); ws.send(JSON.stringify({ t: 'join', token }));
  j.dire = (o) => ws.send(JSON.stringify(o)); j.etre = (q) => j.dire({ t: 's', p: q, ry: 0 }); while (!j.id) await W(30); j.etre(p); return j;
}
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); }
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1106, height: 700 }, hasTouch: TACTILE });
page.on('pageerror', (e) => console.log('erreur :', e.message));
page.on('console', (m) => { if (/\[guidage\]|THREE.*rror/i.test(m.text())) console.log('console :', m.text().slice(0, 300)); });
await page.addInitScript(([p]) => {
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => { if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb); performance.now = () => time; window.bancStep = (ms = 33) => cb(time += ms); return 0; };
}, [arg('palier', 'bas')]);
await page.goto(`${URL0}/?debug&nocadre&meteo=clair`); await page.fill('input[placeholder="Ton pseudo"]', `Pilote${N}`); await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.guidage && window.bancStep, null, { timeout: 300000 }); await W(2500);
const jeton = await page.evaluate(() => window.__game.state.auth?.token); await api('/me/crew', { crew: 'pentes' }, jeton);
const photo = async (nom) => { await page.evaluate(() => bancStep(1)); await page.screenshot({ path: `${OUT}/${nom}.jpg`, type: 'jpeg', quality: 85 }); };
await page.evaluate(() => { const g = window.__game, R = g.post.render; globalThis.__forcePhase = 0.2; window.pas = (n, ms = 33) => { g.post.render = () => {}; try { for (let i = 0; i < n; i++) bancStep(ms); } finally { g.post.render = R; } }; g.ctx.hasInventoryItem = () => true; });
const crewId = (await api('/me', null, jeton)).crew; console.log('crew du pilote :', crewId);
const but = await page.evaluate(() => { const g = window.__game, x = 60, z = 40; return [x, +(g.ctx.terrainHeight(x, z) + 0.2).toFixed(1), z]; });
const allie = await gone('Kevin', crewId, [but[0] + 120, but[1], but[2]]), victime = await gone('Rival', 'guillotiere', [but[0] + 6, but[1], but[2] + 5]);
console.log('crews :', JSON.stringify([allie.crew, victime.crew]));

// 1. aux jumelles, depuis l'esplanade de Fourvière
await page.evaluate(async () => { const g = window.__game, T = g.ctx.pois.find((p) => p.id === 'belvedere-fourviere'); g.state.pointerLocked = true; g.controls.teleport(T.x + 2, g.ctx.terrainHeight(T.x + 2, T.z) + 0.1, T.z, -1.75); g.controls.setLook(-1.75, -0.12); pas(20); g.ctx.voyage.jumelles(true); pas(12); });
await photo('jumelles');
if (TACTILE) await page.tap('#bt-laser'); else await page.mouse.click(553, 350);
await W(400); await page.evaluate(() => pas(2)); await photo('pose');
console.log('posé par le joueur :', await page.evaluate(() => [...window.__game.ctx.guidage.lasers.values()].map((l) => [l.name, l.p])), '| reçu par Kevin :', JSON.stringify(allie.recus.at(-1)), '| Rival :', victime.recus.length);
if (TACTILE) { await page.tap('#bt-laser-fin'); console.log('jumelles rangées au doigt :', await page.evaluate(() => !window.__game.ctx.voyage.jumellesOn)); }
await page.evaluate(() => { window.__game.ctx.voyage.jumelles(false); window.__game.net.send({ t: 'laser', off: 1 }); });

// 2. Kevin éclaire Bellecour, le Rafale arrive du sud
allie.dire({ t: 'laser', p: but }); await W(400); console.log('Rival prévenu :', victime.recus.map((m) => m.t).join());
await page.evaluate(async ([bx, , bz]) => {
  const g = window.__game, it = g.ctx.interactables.find((i) => /Rafale/.test(i.label ?? '')); g.controls.teleport(it.x - 6, g.ctx.terrainHeight(it.x - 6, it.z) + 0.1, it.z, 0); pas(5); it.action(); pas(2);
  let jet = null; g.ctx.scene.traverse((o) => { if (o.userData.setInterieur && o.userData.animer) jet ??= o; }); await jet.userData.charger(); await jet.userData.chargerBord();
  const v = g.controls.vehicle; window.mettre = (d, ecart, alt, cap, V = 180) => { const c = Math.cos(cap), s = Math.sin(cap); g.controls.position.set(bx + s * d + c * ecart, alt, bz + c * d - s * ecart); v.speed = V; v.throttle = 0.7; v.orientation.setFromEuler(new (g.camera.rotation.constructor)(0, cap, 0, 'YXZ')); };
  v.thirdPerson = false; mettre(2300, 70, 300, 0.25); for (let i = 0; i < 12; i++) { pas(1); await new Promise((r) => setTimeout(r, 80)); }
}, but);
const lu = () => page.evaluate(() => { const e = document.getElementById('laser-vol'); return e.style.display === 'none' ? null : e.innerText.replace(/\s+/g, ' '); });
console.log('au loin :', await lu()); await photo('approche');
let n = 0; while (n++ < 400 && !(await page.evaluate(() => { pas(1); return document.getElementById('laser-vol').classList.contains('larguer'); })));
console.log('fenêtre après', n, 'images :', await lu()); await photo('larguer');
await page.evaluate(() => pas(12)); await W(150);
if (TACTILE) await page.tap('#tb-bomb'); else await page.keyboard.press('k');
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = true; pas(14); }); await photo('largage'); console.log('après largage :', await lu());
let k = 0; while (k++ < 300 && !victime.recus.some((m) => m.t === 'explosion')) { await page.evaluate(() => pas(1)); await W(12); }
await W(300); const x = victime.recus.find((m) => m.t === 'explosion');
console.log('chute', k, 'images · écart au laser', x && Math.hypot(...x.p.map((v, i) => v - but[i])).toFixed(1), 'm'); await page.evaluate(() => pas(6)); await photo('impact');
console.log('Rival :', victime.recus.map((m) => m.t + (m.byName ? ` par ${m.byName}` : '')).join(' · ')); console.log('Kevin :', JSON.stringify(allie.recus.filter((m) => m.t === 'laserFin').at(-1)));
console.log('lasers restants :', await page.evaluate(() => window.__game.ctx.guidage.lasers.size), '| losange :', await lu());
await b.close(); allie.ws.close(); victime.ws.close();
