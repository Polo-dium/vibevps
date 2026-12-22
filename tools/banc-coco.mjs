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
  const leger = coco === null; // (second joueur : ville procédurale, palier Bas — deux vraies villes ne tiennent pas en mémoire)
  if (a('procedurale') || leger) await p.route('**/lyon-osm.json*', (r) => r.abort());
  await p.addInitScript(() => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(...x) { super(...x); if (/\/ws$/.test(x[0])) window.__ws = this; } }; });
  await p.addInitScript((pal) => { localStorage.setItem('lyon_quality', pal); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); }, leger ? 'bas' : arg('palier', 'bas'));
  await p.goto(`${URL0}?debug&nocadre&coco${coco ? `=${coco}` : ''}`, { timeout: 180_000 });
  const champ = p.locator('input[placeholder="Ton pseudo"]');
  await champ.waitFor({ timeout: 240_000 });
  await champ.fill(nom); await p.locator('#name-go').click();
  await p.waitForFunction(() => window.__game?.coco?.s, null, { timeout: 240_000 });
  console.log(`${nom} est dans le local`, await p.evaluate(() => window.__game.coco.s.code));
  return {
    nom, p,
    etat: () => p.evaluate(() => { const c = window.__game.coco; return { ...c.s, moi: c.moi }; }),
    va: (u, v, yaw = Math.PI, pitch = 0) => p.evaluate(async ([u, v, y, q]) => { const c = window.__game.coco; c.controls.teleport(c.ox + v, c.y0 + 1.75, u, y); c.controls.setLook(y, q); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); await new Promise((r) => setTimeout(r, 200)); }, [u, v, yaw, pitch]), // (la position est partie au serveur)
    fait: (x, plus = {}) => p.evaluate(([x, plus]) => window.__game.coco.envoyer(x, plus), [x, plus]),
    avance: (x) => p.evaluate((x) => window.__game.coco.avancer(x), x),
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
const B = SOLO ? null : await joueur(`Fanchon${NO}`, null);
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
await A.va(7.4, 0); await attendre(7000); await A.photo('02-revelation'); await A.va(9.3, -1.6, Math.PI / 2); await attendre(900); await A.photo('02b-gardien');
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
    const trou = await jusqua(P, (s) => s.fosse && s.coco.lieu === 'fosse', 'mauvaise dalle : on tombe');
    const age = async (sec) => { await P.p.waitForFunction((x) => { const c = window.__game.coco.chute; return !c || (performance.now() - c.t0) / 1000 > x; }, sec, { timeout: 30_000, polling: 30 }); };
    if (G && !P.mort) { // sans corde : on meurt, et tout le monde repart du début
      P.mort = true; await age(9.6); await P.photo('05-attaque');
      await jusqua(P, (s) => !s.fosse && s.morts === 1 && s.tour === 0, 'sans corde : mort'); await attendre(4500);
      for (const j of [P, G]) verif(await j.p.evaluate(() => { const c = window.__game.coco; return c.controls.position.z < 3 && Math.abs(c.controls.position.y - c.y0) < 2.2; }), `${j.nom} repart du début`);
      await P.photo('05-reprise'); return traverser(P, G, zone, prefixe);
    }
    await age(0.9); await P.photo('05-chute');
    if (G) { const c = R.centreDalle(trou.fosse); await G.va(c.u - 1.75, c.v, Math.PI, -1.15); await age(3.2); await P.photo('05-face-porte'); await age(4.6); await G.photo('05-vu-d-en-haut'); await G.fait('corde'); }
    else for (const [x, n] of [[3.2, 'face-porte'], [4.6, 'tigre'], [6.35, 'morsure'], [7.1, 'tas'], [8.35, 'griffe'], [9.9, 'remonte']]) { await age(x); await P.photo(`05-${n}`); }
    await jusqua(P, (s) => !s.fosse && s.coco.lieu === 'socle', 'la corde'); await attendre(3800);
    verif(await P.p.evaluate(() => { const c = window.__game.coco; return Math.abs(c.controls.position.y - c.y0) < 2.2; }), 'remonté');
    await P.va(R.SOCLES[0].u - 1.8, 0.4); await attendre(500); await P.fait('prendre'); await jusqua(P, (s) => s.coco.par === s.moi, 'on la reprend');
  }
  const pts = dalles(e.graine, zone); let i = 0, ouvert = false;
  const ouvrir = async () => { // la barrière : le porteur montre, l'autre tire
    ouvert = true;
    const q = await P.etat(); verif(q.sym >= 0, 'le porteur voit le symbole'); if (G) verif((await G.etat()).sym == null, 'le guide ne le voit pas');
    await attendre(1500); await P.photo(`${prefixe}-symbole`);
    const faux = (q.sym + 1) % 4;
    if (G) {
      await G.va(R.LEVIERS[faux].u, 4.5, Math.PI + 1.2, -0.1); await attendre(700); await G.fait('levier', { i: faux });
      await jusqua(P, (s) => s.sym != null && s.sym !== q.sym, 'mauvais levier : le symbole change');
      await attendre(2500);
    }
    const sym = (await P.etat()).sym;
    await P.fait('signe', { k: R.SYMBOLES[sym] }); await attendre(450);
    if (G) { await G.photo(`${prefixe}-leviers`); await G.va(R.LEVIERS[sym].u, 4.5, Math.PI + 1.2, -0.1); await attendre(700); await G.fait('levier', { i: sym }); }
    await jusqua(P, (s) => s.ouvert, 'la barrière s’ouvre');
  };
  for (const [u, v] of pts) {
    if (zone && !ouvert && u > R.VERROU_U) await ouvrir();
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
const F = B ?? A, tous = [A, B].filter(Boolean), ensemble = (f) => Promise.all(tous.map(f));
// la porte timide : fermée tant qu'on la regarde
for (const j of tous) await j.va(43.4, j === F ? 0.6 : -1.4, Math.PI); await attendre(1500);
verif(!(await F.etat()).timide, 'regardée, la porte reste fermée'); await F.photo('08-timide-fermee');
for (const j of tous) await j.va(45.4, j === F ? 0.6 : -0.8, 0); await jusqua(F, (s) => s.timide, 'dos tourné, elle s’ouvre'); await attendre(2600); await F.p.evaluate(() => { window.__game.coco.controls.setLook(Math.PI, 0); }); await attendre(120); await F.photo('08-timide-ouverte');
for (const j of tous) await j.va(49, j === F ? 0.6 : -1.5, Math.PI); await attendre(1200); await F.photo('08-fond-porteur');
const pose = async (k) => { const q = R.RECEPTACLES[k]; await F.va(q.u - 2, q.v); await attendre(500); await F.fait('poser', { ou: q.id }); };
await pose(0); await jusqua(F, (s) => s.effet === 'negatif', 'serveur : tout en négatif'); await attendre(700); await F.photo('09-negatif');
await pose(1); await jusqua(F, (s) => s.effet === 'renverse', 'corbeille : la pièce se retourne'); await F.va(50.5, 0.5); await attendre(700); await F.photo('09-tourne'); await attendre(3200); await F.photo('09-renverse');
await F.va(R.INTERRUPTEUR.u - 1.6, R.INTERRUPTEUR.v, Math.PI, -0.5); await attendre(700); await F.photo('09-interrupteur'); await F.fait('interrupteur'); await jusqua(F, (s) => !s.effet, 'le bas est revenu en bas'); await attendre(2600);
await pose(2); await jusqua(F, (s) => s.phase === 'choix', 'le café l’avale'); await attendre(5600); await F.photo('10-question');
await A.va(R.FINAUX[0].u, R.FINAUX[0].v + 1.2); await B?.va(R.FINAUX[1].u, R.FINAUX[1].v - 1.2); await attendre(900);
await Promise.all([A.fait('bouton', { i: 0 }), B?.fait('bouton', { i: 1 })]);
await jusqua(F, (s) => s.phase === 'fini', 'supprimée à deux');
const a_ = async (sec) => ensemble(async (j) => { const t = await j.p.evaluate(() => window.__game.coco.tFin); if (t < sec) await j.avance(sec - t); });
await F.va(50, 1.5, Math.PI + 0.5); await a_(3); await attendre(500); await F.photo('10-noir');
await a_(9.4); await attendre(1500); await F.photo('11-gardien'); await a_(18.1); await attendre(700); await F.photo('11-fige'); await attendre(2600); await F.photo('11-tombe');
await A.va(R.L - 4.6, 0.2); await a_(27); await attendre(300); await A.photo('12-mur');
await A.va(R.L + 1.0, 0.6, Math.PI, -0.3); await B?.va(R.L + 1.2, 2.8, Math.PI + 0.3, -0.3); await a_(38); await attendre(1500); await A.photo('13-lyon');
await A.va(R.L + 1.3, -2.6, Math.PI - 0.35, -0.42); await attendre(1200); await A.photo('13-crayon');
await A.va(R.L + 1.3, 0.1, Math.PI, -0.72); await a_(42); await attendre(1500); await A.photo('14-pions');
await A.va(R.L - 1.5, 0, Math.PI, 0.35); await a_(55); await attendre(1500); await A.photo('15-geante');
await A.va(R.L + 0.2, 3.6, Math.PI + 0.7, -0.2); await a_(66); await attendre(1500); await A.photo('16-imprimante');
const presser = async (j) => { await j.p.evaluate(() => { const c = window.__game.ctx, q = window.__game.coco.controls.position; c.interactables.find((i) => /diplôme/.test(i.label) && (!i.when || i.when())).action(); }); };
await presser(A); await attendre(600); await A.photo('17-diplome');
for (const [t, f] of [['La légende', '18-legende'], ['vraie histoire', '19-vraie']]) { await A.p.getByText(t).last().click(); await attendre(400); await A.photo(f); }
await A.p.getByText('Retour au diplôme').click();
// Recommencer : seul, tout de suite ; à deux, avec l'accord de l'autre
const g0 = (await A.etat()).graine;
await A.p.getByText('Rejouer').click();
if (B) {
  await B.p.locator('.coco-vote').waitFor({ timeout: 8000 }); await B.photo('20-vote');
  verif((await A.etat()).phase === 'fini', 'on attend l’accord de l’autre');
  await B.p.getByRole('button', { name: 'Aussi' }).click();
}
for (const j of tous) await jusqua(j, (s) => s.phase === 'sas' && s.graine !== g0 && s.joueurs.length === tous.length, `${j.nom} : nouvelle partie`);
await attendre(1200);
for (const j of tous) verif(await j.p.evaluate(() => { const c = window.__game.coco, q = c.controls.position; return q.z < 3 && c.k === 0 && !document.querySelector('.coco-page, .coco-vote'); }), `${j.nom} : revenu au sas, rien ne traîne`);
if (B) { // coupure réseau : on revient dans le même local, sans perdre l'autre
  const avant = (await B.etat()).code, moi = (await B.etat()).moi;
  await B.p.evaluate(() => window.__ws.close());
  await jusqua(A, (s) => s.joueurs.length === 1, 'coupure : l’autre le voit partir');
  await jusqua(B, (s) => s.code === avant && s.moi !== moi && s.joueurs.length === 2, 'reconnexion dans le même local');
}
await A.p.getByRole('button', { name: 'Sortir' }).click(); await attendre(3000); await A.photo('21-lyon');
verif(await A.p.evaluate(() => !document.querySelector('.coco-ui') && window.__game.controls.position.y > -50 && !window.__game.ctx.dansCoco && !/coco/.test(location.search)), 'retour à Lyon propre');
console.log(erreurs ? `${erreurs} PROBLÈME(S)` : 'TOUT EST BON');
await nav.close(); process.exit(erreurs ? 1 : 0);
