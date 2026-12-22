// Banc du mini-jeu coco.png : deux navigateurs jouent la partie entière,
// captures à chaque étape. Serveur de dev requis (npm run dev).
//   node tools/banc-coco.mjs [--out=/tmp/coco] [--palier=bas] [--solo] [--tactile] [--procedurale]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import * as R from '../shared/coco-regles.js';

const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const a = (n) => process.argv.includes(`--${n}`);
const OUT = arg('out', '/tmp/coco'), URL0 = arg('url', 'http://localhost:5173/'), SOLO = a('solo');
fs.mkdirSync(OUT, { recursive: true });
const nav = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'],
});
const [vw, vh] = arg('size', a('tactile') ? '915x412' : '960x540').split('x').map(Number);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let erreurs = 0;
const NO = Math.floor(Math.random() * 900 + 100); // (un pseudo ne sert qu'une fois)
async function joueur(nom, coco) {
  const c = await nav.newContext({ viewport: { width: vw, height: vh }, hasTouch: a('tactile') });
  const p = await c.newPage();
  p.on('pageerror', (e) => { erreurs++; console.log(`[${nom}] erreur : ${e.message}`); });
  p.on('console', (m) => { if (/coco|shader|THREE.*rror/i.test(m.text()) && ['error', 'warning'].includes(m.type())) { erreurs++; console.log(`[${nom}] ${m.text().slice(0, 600)}`); } });
  if (a('procedurale')) await p.route('**/lyon-osm.json*', (r) => r.abort());
  await p.addInitScript((pal) => { localStorage.setItem('lyon_quality', pal); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); }, arg('palier', 'bas'));
  await p.goto(`${URL0}?debug&nocadre&coco${coco ? `=${coco}` : ''}`);
  const champ = p.locator('input[placeholder="Ton pseudo"]');
  await champ.waitFor({ timeout: 240_000 });
  await champ.fill(nom); await p.locator('#name-go').click();
  await p.waitForFunction(() => window.__game?.coco?.s, null, { timeout: 240_000 });
  console.log(`${nom} est dans le local`, await p.evaluate(() => window.__game.coco.s.code));
  return {
    nom, p,
    etat: () => p.evaluate(() => { const c = window.__game.coco; return { ...c.s, moi: c.moi }; }),
    va: (u, v, yaw = Math.PI, pitch = 0) => p.evaluate(([u, v, y, q]) => { const c = window.__game.coco; c.controls.teleport(c.ox + v, c.y0 + 1.75, u, y); c.controls.setLook(y, q); }, [u, v, yaw, pitch]),
    fait: (x, plus = {}) => p.evaluate(([x, plus]) => window.__game.coco.envoyer(x, plus), [x, plus]),
    photo: async (f) => { await p.screenshot({ path: path.join(OUT, `${f}.png`), timeout: 90_000 }); console.log('capture', f); },
  };
}
const dalles = (graine, zone) => { // centres des dalles sûres, dans l'ordre
  const ch = R.chemin(graine, zone), pts = []; let c = null;
  ch.forEach((s, r) => {
    const suite = r + 1 < ch.length ? [...s].find((k) => ch[r + 1].has(k)) : [...s][0];
    c ??= [...s][0];
    const pas = Math.sign(suite - c);
    for (;; c += pas) { pts.push([R.ZONES[zone] + (r + 0.5) * R.DU, -R.W / 2 + (c + 0.5) * R.DV]); if (c === suite) break; }
  });
  return pts;
};
const verif = (ok, quoi) => { if (!ok) erreurs++; console.log(ok ? '✓' : '✗', quoi); };
const jusqua = async (j, f, quoi, ms = 15_000) => { const t = Date.now(); let e; do { e = await j.etat(); if (f(e)) { verif(true, quoi); return e; } await attendre(250); } while (Date.now() - t < ms); verif(false, `${quoi} ${JSON.stringify(e)}`); return e; };

const A = await joueur(`Polo${NO}`, SOLO ? 'solo' : '');
const B = SOLO ? null : await joueur(`Fanchon${NO}`, '');
await attendre(1500);
await A.photo('01-sas');
// à pied, pour de vrai : la porte et les murs arrêtent
const marche = async (j, touche, ms) => { await j.p.evaluate(() => { window.__game.state.pointerLocked = true; }); await j.p.keyboard.down(touche); const lire = () => j.p.evaluate(() => { const c = window.__game.coco; return { u: c.controls.position.z, v: c.controls.position.x - c.ox, y: c.controls.position.y - c.y0 }; });
  let q = await lire(); // jusqu'à ce qu'il n'avance plus (le rendu logiciel marche lentement)
  for (let i = 0; i < 25; i++) { await attendre(ms); const n = await lire(); const fixe = i && Math.hypot(n.u - q.u, n.v - q.v) < 0.02; q = n; if (fixe) break; }
  await j.p.keyboard.up(touche); return q; };
if (!a('tactile')) {
  await A.va(1.5, 0); let q = await marche(A, 'KeyW', 1200); verif(q.u > 3.5 && q.u < 6.4 && q.y < 3, `la porte fermée arrête (u = ${q.u.toFixed(2)})`);
  await A.va(3, 0); q = await marche(A, 'KeyA', 1200); verif(q.v > 3 && q.v < 6, `gauche = v croissant, le mur arrête (v = ${q.v.toFixed(2)})`);
}
await A.va(R.BOUTONS[0].u, R.BOUTONS[0].v + 1.2); await B?.va(R.BOUTONS[1].u, R.BOUTONS[1].v - 1.2); await attendre(900);
await Promise.all([A.fait('bouton', { i: 0 }), B?.fait('bouton', { i: 1 })]);
let e = await jusqua(A, (s) => s.phase === 'coco', 'la porte s’ouvre à deux');
await A.va(7.4, 0); await attendre(6000); await A.photo('02-revelation'); await A.va(9.3, -1.6, Math.PI / 2); await attendre(900); await A.photo('02b-gardien');
await A.va(8.2, -1.2, Math.PI / 2 + 0.35); await attendre(1500); await A.photo('03-gardien');
async function traverser(P, G, zone, prefixe) {
  await P.va(R.SOCLES[zone].u - 1.8, 0.4); await attendre(500); await P.fait('prendre');
  e = await jusqua(P, (s) => s.coco.par === s.moi, `${P.nom} porte Coco`);
  await G?.va(R.ZONES[zone] + 1.5, -5, Math.PI + 0.6, -0.35);
  await P.va(R.ZONES[zone] - 1, 0, Math.PI, -0.2); await attendre(4500);
  if (G) { await G.photo(`${prefixe}-guide`); await G.fait('signe', { k: 'gauche' }); }
  await attendre(400); await P.photo(`${prefixe}-porteur`);
  if (!zone) { // une chute exprès
    const col = [0, 1, 2, 3, 4].find((c) => !R.dalleSure(e.graine, 0, 0, c));
    await P.va(R.ZONES[0] + 1, -R.W / 2 + (col + 0.5) * R.DV);
    await jusqua(P, (s) => s.chutes[0] === 1 && s.coco.par == null, 'mauvaise dalle : Coco tombe');
    await P.p.locator('.coco-plante').waitFor({ timeout: 8000 }).catch(() => verif(false, 'faux plantage visible'));
    await P.photo('05-plantage'); await attendre(4500);
    await P.va(R.SOCLES[0].u - 1.8, 0.4); await attendre(500); await P.fait('prendre'); await jusqua(P, (s) => s.coco.par === s.moi, 'on la reprend');
  }
  const pts = dalles(e.graine, zone); let i = 0;
  for (const [u, v] of pts) {
    await P.va(u, v, Math.PI, -0.15); await attendre(420);
    if (++i === Math.ceil(pts.length / 2)) {
      await attendre(3500);
      if (G) { await G.va(u + 5.5, v > 0 ? v - 2 : v + 2, 0.25); await P.va(u, v, Math.PI + (v > 0 ? -0.3 : 0.3), 0); await attendre(1800); if (zone) { await P.va(u, v, 0.2, 0); await G.va(u - 2.6, v, Math.PI, -0.1); await attendre(1500); await P.photo('07-ami-png'); await P.va(u, v, Math.PI, 0); } }
      await P.photo(`${prefixe}-milieu`); await G?.photo(`${prefixe}-milieu-guide`);
    }
  }
  verif((await P.etat()).coco.par === e.moi, `zone ${zone + 1} franchie`);
}
await traverser(A, B, 0, '04-A');
await A.va(R.SOCLES[1].u - 1.6, 0.4); await attendre(500); await A.fait('poser', { ou: 'relais' });
await jusqua(A, (s) => s.tour === 1, 'relais posé');
if (B) { await A.fait('prendre'); await attendre(800); verif((await A.etat()).coco.par == null, 'le même porteur est refusé'); }
await (B ?? A).va(25, -2, Math.PI - 0.5); await attendre(800); await (B ?? A).photo('06-relais');
await traverser(B ?? A, B ? A : null, 1, '07-B');
const F = B ?? A;
await F.va(41, 0.3); await attendre(1200); await F.photo('08-fond-porteur');
if (B) { await A.va(40.6, 0); await attendre(1200); await A.photo('08-fond-guide'); }
await F.va(R.RECEPTACLES[0].u - 1.6, R.RECEPTACLES[0].v); await attendre(500); await F.fait('poser', { ou: 'serveur' }); await attendre(1500); await F.photo('09-refus');
await F.va(R.RECEPTACLES[2].u - 2, R.RECEPTACLES[2].v); await attendre(500); await F.fait('poser', { ou: 'gobelet' });
await jusqua(F, (s) => s.phase === 'fini', 'Coco est au frais');
await F.va(42.2, 3.2); await attendre(2600); await F.photo('10-gobelet');
await attendre(6500); await A.photo('11-diplome');
for (const [t, f] of [['La légende', '12-legende'], ['vraie histoire', '13-vraie']]) { await A.p.getByText(t).last().click(); await attendre(400); await A.photo(f); }
await A.p.getByText('Retour au diplôme').click(); await A.p.getByText('Rentrer à Lyon').click(); await attendre(3000); await A.photo('14-lyon');
verif(await A.p.evaluate(() => !document.querySelector('.coco-ui') && window.__game.controls.position.y > -50 && !window.__game.ctx.dansCoco && !/coco/.test(location.search)), 'retour à Lyon propre');
console.log(erreurs ? `${erreurs} PROBLÈME(S)` : 'TOUT EST BON');
await nav.close(); process.exit(erreurs ? 1 : 0);
