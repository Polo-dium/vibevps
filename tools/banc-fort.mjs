// Banc du fort des Gones : joue le prologue À PIED dans le vrai jeu (portail, badge, monte-charge, trois
// vérifications, alerte), puis décolle par la piste souterraine. Chaque étape est vérifiée et photographiée.
//   npm run dev, puis node tools/banc-fort.mjs [--palier=bas] [--out=/tmp/fort] [--quoi=pied,vol] [--tactile]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* global */ }
  return import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
}
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/fort'), QUOI = arg('quoi', 'pied,vol').split(','), tactile = process.argv.includes('--tactile');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 854, height: 480 }, hasTouch: tactile });
let erreurs = 0;
page.on('pageerror', (e) => { erreurs++; console.log('ERREUR', e.message); });
page.on('console', (m) => { if (m.type() === 'error' && /fort/.test(m.text())) { erreurs++; console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_arcade_tutorial_v1: '3' })) localStorage.setItem(k, v); }, arg('palier', 'bas'));
await page.goto(`${arg('url', 'http://127.0.0.1:5173')}/?debug&meteo=clair&ville=montsdor&nocadre${process.argv.includes('--objets') ? '&objets' : ''}`);
await page.fill('input[placeholder="Ton pseudo"]', `Fort${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.__game?.ctx?.fort && window.__game.ctx.worldBound, null, { timeout: 400000 });
await page.waitForTimeout(5000);
await page.evaluate(() => {
  const g = window.__game, { ctx, controls } = g, F = ctx.fort, W = (ms) => new Promise((r) => setTimeout(r, ms)), P = () => ctx.playerPos();
  g.state.pointerLocked = true; [...document.querySelectorAll('button')].filter((b) => /^[×✕]$/.test(b.textContent.trim()) && b.offsetParent).forEach((b) => b.click());
  const touche = (c, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true }));
  window.__b = {
    ou: () => { const p = P(); return [p.x, p.y, p.z].map((v) => +v.toFixed(1)).concat(F.salle?.id ?? '-'); },
    // marcher jusqu'à (x, z), pas à pas ; rend false si l'on n'avance plus
    async va(...pts) {
      for (const [x, z] of pts) {
        let av = 1e9, colle = 0; touche('KeyW', true);
        for (;;) {
          const p = P(), d = Math.hypot(x - p.x, z - p.z); if (d < 0.9) break;
          controls.setLook(Math.atan2(-(x - p.x), -(z - p.z)), 0); await W(60);
          if (d > av - 0.05) colle += 60; else { colle = 0; av = d; } if (colle > 9000) { touche('KeyW', false); return `bloqué à ${window.__b.ou()} vers ${x},${z}`; }
        }
      }
      touche('KeyW', false); return true;
    },
    // l'interaction que proposerait le jeu, ici, maintenant
    async e(re, max = 60) {
      for (let i = 0; i < max; i++) {
        const p = P(), l = ctx.interactables.filter((it) => (it.y0 == null || p.y >= it.y0) && (it.y1 == null || p.y <= it.y1) && (!it.when || it.when()) && Math.hypot(it.x - p.x, it.z - p.z) < it.r && re.test(it.label));
        if (l.length) { const n = l[0].label; l[0].action(); return n; } await W(150);
      }
      return `rien (${ctx.interactables.filter((it) => Math.hypot(it.x - P().x, it.z - P().z) < it.r + 2 && Math.abs((it.y ?? P().y) - P().y) < 4).map((it) => it.label)})`;
    },
    async fini() { await W(400); for (let i = 0; i < 400 && (F.gens.occupe() || F.histoire.enScene()); i++) { F.gens.passer(); await W(220); } await W(500); },
    async attend(f, s = 90) { for (let i = 0; i < s * 5; i++) { if (f()) return true; await W(200); } return false; },
  };
});
const ok = (nom, v, attendu = true) => { const bon = attendu instanceof RegExp ? attendu.test(v) && !/^rien/.test(v) : JSON.stringify(v) === JSON.stringify(attendu); if (!bon) erreurs++; console.log(bon ? '✔' : '✘', nom, bon ? '' : JSON.stringify(v)); if (!bon && /bloqué|^rien/.test(v)) { console.log('arrêt'); process.exit(1); } };
const photo = async (n) => page.screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 88 });
const f = (code) => page.evaluate(`(async () => { const g = window.__game, ctx = g.ctx, F = ctx.fort, b = window.__b, CZ = -262, AX = -195, W = (ms) => new Promise((r) => setTimeout(r, ms)); ${code} })()`);

// personne ne doit être debout dans un meuble ni assis dans le vide
ok('personne ne traverse un meuble', await f(`for (const p of ['haut', 'galerie', 'commande', 'labo', 'infirmerie', 'mess', 'hangar', 'boule']) F.faire(p); const L = [];
  for (const [n, x, y, z] of [...Object.entries(F.gens.POSTES).map(([k, P]) => [k, ...P.p]), ...F.gens.FIGURANTS.map((q) => [q[0], q[2], q[3], q[4]])]) for (const c of ctx.colliders.nearby(x, z, 2)) {
    if (c.seg || c.maxY < y + 0.15 || c.minY > y + 1.7) continue; if (Math.hypot(Math.max(c.minX - x, 0, x - c.maxX), Math.max(c.minZ - z, 0, z - c.maxZ)) < 0.3) L.push(n); } return L`), []);
const depuis = Number(arg('depuis', 0)); // 1 : reprendre au hangar
if (QUOI.includes('pied')) {
  if (!depuis) {
  await f("F.histoire.recommencer(); g.controls.teleport(-394, 527.4, CZ + 1, -1.57);"); await page.waitForTimeout(2500); await photo('1-parvis');
  ok('le portail s’ouvre, on entre', await f('return b.va([-383, CZ], [-345, CZ])'));
  ok('le sas reste fermé sans badge', await f('return b.va([-312, CZ - 1])'), /bloqué/);
  ok('on parle à l’adjudant-chef', await f('await b.va([-332, CZ + 1.4]); return b.e(/adjudant/)'), /adjudant/); await page.waitForTimeout(2500); await photo('2-mornant');
  await f('await b.fini()'); ok('badge 1', await f('return F.badge'), 1);
  ok('on passe le sas, on monte sur le plateau', await f('return b.va([-322, CZ], [-300, CZ], [-283, CZ + 3])')); ok('bouton du monte-charge', await f('return b.e(/Descendre/)'), /Descendre/);
  await page.waitForTimeout(2500); await photo('3-monte-charge'); ok('arrivé en bas', await f('return b.attend(() => Math.abs(F.e.monte - 496) < 0.01, 120)')); ok('les pieds sur le plateau', await f('return Math.abs(g.controls.position.y - 496) < 0.3'));
  ok('galerie, place, commandement', await f('return b.va([-262, CZ], [-216, CZ], [-206, CZ - 8], [AX, CZ - 21], [AX, -293], [AX + 1.6, -294.4])')); await photo('4-commande');
  await f('await b.e(/général/)'); await page.waitForTimeout(2000); await photo('5-brindas'); await f('await b.fini()'); ok('mission reçue', await f('return F.histoire.etat.etape'), 2);
  }
  if (depuis) await f("F.histoire.aller({ etape: 2, radar: 0, cle: 0, souche: 0 }); g.controls.teleport(AX, 496.05, -293, 0); await W(4000);");
  ok('vers le hangar', await f('return b.va([AX, -285], [AX, CZ - 22], [-206, CZ - 8], [-207, CZ + 6], [AX, CZ + 21], [AX, -204], [AX + 9, -165])')); await photo('6-hangar');
  ok('Zita', await f('return b.e(/Zita/)'), /Zita/); await page.waitForTimeout(1500); await photo('7-zita'); await f('await b.fini()');
  ok('escalier de la vigie', await f('return b.va([AX - 14, -140], [-217.8, -146.5], [-217.8, -163], [-214.6, -178])')); ok('la clé', await f('return b.e(/clé/)'), /clé/); await photo('8-vigie');
  ok('retour chez Zita', await f('return b.va([-217.8, -163], [-217.8, -146.5], [AX - 14, -140], [AX + 9, -152], [AX + 8.2, -161.6])')); await f('await b.e(/Zita/); await b.fini()'); ok('hangar au vert', await f('return F.histoire.etat.cle'), 3);
  ok('au laboratoire', await f('return b.va([AX, -200], [AX, CZ + 20], [-192, CZ + 6], [-183, CZ], [-174, CZ], [-155, CZ], [-155, -268.5], [-155, -274], [-153, -277.4])')); await f('await b.e(/professeur/)'); await page.waitForTimeout(1500); await photo('9-labo'); await f('await b.fini()');
  ok('à l’infirmerie', await f('return b.va([-155, -274], [-155, -264], [-155, -255.5], [-158.6, -252.6])')); await f('await b.e(/docteur/)'); await page.waitForTimeout(1500); await photo('10-infirmerie'); await f('await b.fini()'); ok('labo au vert', await f('return F.histoire.etat.souche'), 2);
  ok('ascenseur de verre', await f('return b.va([-155, -260], [-174, CZ], [-184, CZ], [-190, CZ + 6], [AX, CZ + 7], [-201.5, CZ + 3], [-198.6, CZ], [AX - 0.5, CZ])')); await f('await b.e(/boule/)'); await page.waitForTimeout(6000); await photo('11-verre');
  ok('en haut', await f('return b.attend(() => F.verre.v === 0 && F.e.verre > 600, 150)')); ok('sous la boule', await f('return b.va([-191.2, CZ], [-184.6, CZ], [-183.2, CZ - 4], [-179.4, CZ - 4.2])'));
  await f('await b.e(/Octave/)'); await page.waitForTimeout(1500); await photo('12-octave'); await f('await b.fini(); await b.va([-177.2, CZ - 4.6])');
  ok('antenne verrouillée deux fois', await f(`for (let i = 0; i < 900 && F.histoire.etat.radar !== 2; i++) { const a = -((Date.now() % 10000) / 10000) * Math.PI * 2, d = Math.atan2(Math.sin(-(a + 0.62)), Math.cos(-(a + 0.62))); if (Math.abs(d) < 0.3) { await b.e(/Verrouiller/, 1); await W(900); } await W(40); } await b.fini(); return F.histoire.etat.radar`), 2); await photo('13-boule');
  ok('tout est au vert', await f('return F.histoire.etat.etape'), 3);
  ok('redescendre', await f('await b.va([-183.2, CZ - 4], [-184.6, CZ], [-191.2, CZ], [AX - 0.5, CZ]); await b.e(/Redescendre/); return b.attend(() => F.verre.v === 0 && F.e.verre < 497, 150)'));
  ok('au commandement', await f('return b.va([-198.6, CZ], [-201.5, CZ - 5], [AX, CZ - 21], [AX, -293], [AX + 1.6, -294.4])')); await f('b.e(/général/)'); await f('await W(1200); for (let i = 0; i < 3; i++) { F.gens.passer(); await W(1400); } g.controls.setLook(0, 0.12); await W(3500);'); await photo('14-alerte');
  await f('await b.fini()'); await page.waitForTimeout(2500); await photo('15-a-suivre'); await page.waitForTimeout(8000); ok('prologue fini, badge 2', await f('return [F.histoire.etat.etape, F.badge, F.alerte]'), [4, 2, 0]);
}
if (QUOI.includes('auto')) { // en voiture : portail, sas (badge), plateau qui part tout seul, galerie
  const r = await f(`F.histoire.aller({ etape: 4 }); const { createCarRig } = await import('/src/world/carModels.js'); const rig = createCarRig('suv', 0x3a4a45); ctx.scene.add(rig.group); rig.group.position.set(-400, 527.3, CZ);
    const v = { heading: -Math.PI / 2, speed: 0, kind: 'suv', maxSpeed: 30, accel: 14, grip: 4, turn: 1.6 }; window.__v = v; g.controls.teleport(-400, 527.4, CZ, -1.57); ctx.startDrive(v, rig.group); await W(800);
    const K = (on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: 'KeyW', bubbles: true })), J = []; const roule = async (x, s) => { for (let i = 0; i < s * 20; i++) { const p = g.controls.position; v.heading = -Math.PI / 2 + Math.max(-0.3, Math.min(0.3, (p.z - CZ) * 0.05)) * 1; K(p.x < x - 1.5 && Math.hypot(v.vx ?? 0, v.vz ?? 0) < 9); if (p.x > x - 1.5) break; await W(50); } K(false); J.push(b.ou()); };
    await roule(-322, 40); await roule(-285, 40); await b.attend(() => Math.abs(F.e.monte - 496) < 0.01, 90); await W(800); J.push(b.ou()); await roule(-220, 60); return J;`);
  console.log(JSON.stringify(r)); ok('la voiture descend au fort', Math.abs(r.at(-1)[1] - 496) < 0.6 && r.at(-1)[0] > -230); await photo('30-auto');
}
if (QUOI.includes('vol')) {
  await f("F.faire('place'); F.faire('sasHangar'); F.faire('hangar'); F.faire('piste'); g.controls.teleport(AX - 4, 496.1, -160.5, 0);"); await page.waitForTimeout(9000); await photo('20-rafale');
  ok('à bord', await f('return b.e(/Rafale/)'), /Piloter/); await page.waitForTimeout(1500); console.log(JSON.stringify(await f('const A = F.rafale; return { vol: A?.auVol(), pilote: !!g.state.driving, car: A && [A.car.speed, A.car.heading], g: A?.groupe.position.toArray(), p: b.ou() }')));
  const r = await f(`const t0 = performance.now(), T = []; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })); let bas = 1e9, ecart = 0; for (let i = 0; i < 1200; i++) { const p = g.controls.position; if (i % 6 === 0) T.push([p.x, p.y, p.z].map(Math.round)); if (p.z < 104) ecart = Math.max(ecart, Math.abs(p.x - AX)); else bas = Math.min(bas, p.y - ctx.terrainHeight(p.x, p.z)); if (p.z > 900) break; await W(50); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })); const p = g.controls.position; return { ecart: +ecart.toFixed(1), bas: Math.round(bas), fin: [p.x, p.y, p.z].map(Math.round), T: T.filter((_, k) => k % 3 === 0).slice(-14) };`);
  console.log(JSON.stringify(r)); ok('sorti de la montagne, en l’air', r.fin[2] > 900 && r.ecart < 5); await photo('21-dehors');
}
console.log(erreurs ? `${erreurs} erreur(s)` : 'tout est bon'); await browser.close(); process.exit(erreurs ? 1 : 0);
