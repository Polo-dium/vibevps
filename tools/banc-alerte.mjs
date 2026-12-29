// Banc de l'alerte rouge du fort : on abat le factionnaire de la galerie, la garde sort, on relève et on photographie.
//   npm run dev, puis node tools/banc-alerte.mjs [--lyon] [--palier=bas] [--out=/tmp/alerte] [--url=…] [--quoi=tir,vagues,cache,sortie,histoire,mort]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (n, d) => process.argv.find((v) => v.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, OUT = arg('out', '/tmp/alerte'), QUOI = arg('quoi', 'tir,vagues,cache,sortie,histoire,mort').split(','), t0 = Date.now();
fs.mkdirSync(OUT, { recursive: true }); const dit = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)} s`, ...a);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 960, height: 600 } }); let erreurs = 0;
page.on('pageerror', (e) => { erreurs++; dit('ERREUR', e.message); }); page.on('console', (m) => { if (/\[fort\]|\[riposte\]|THREE.*shader|TypeError/i.test(m.text()) && !/Chargement/.test(m.text())) { erreurs++; dit('CONSOLE', m.text().slice(0, 900)); } });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_arcade_tutorial_v1: '3', lyon_fort: JSON.stringify({ acte: 0, etape: 4, radar: 2, cle: 3, souche: 2, r: 0 }) })) localStorage.setItem(k, v); }, arg('palier', 'bas'));
await page.goto(`${arg('url', 'http://127.0.0.1:5173')}/?debug&meteo=clair&noclips&nocadre${process.argv.includes('--lyon') ? '&or' : '&ville=montsdor'}`); await page.fill('input[placeholder="Ton pseudo"]', `Rouge${Date.now() % 1e6}`); await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
if (process.argv.includes('--lyon')) { // le fort bâti dans la carte de Lyon (repère décalé : world/decale.js)
  await page.waitForFunction(() => window.__game?.ctx?.carteContinue && window.__game.ctx.combat, null, { timeout: 400000 }); await page.waitForTimeout(3000); dit('Lyon prêt'); dit('Monts d’Or', await page.evaluate(async () => { const g = window.__game, C = g.ctx.carteContinue, r0 = g.post.render; globalThis.__orBudget = 60; g.post.render = () => {}; C.charger(); for (let i = 0; i < 1200 && C.etat !== 'pret' && C.etat !== 'echec'; i++) await new Promise((r) => setTimeout(r, 200)); const D = C.O; const c = g.controls, t = c.teleport.bind(c); window.__dec = D; const [ax, ay, az] = D.dehors(0, 0, 0); c.teleport = (x, y, z, r) => t(x + ax, y + ay, z + az, r); g.post.render = r0; return `${C.etat} ${C.jalon} ${C.erreur ?? ''}`; }));
}
await page.waitForFunction(() => window.__game?.ctx?.fort?.rouge && window.__game.ctx.combat, null, { timeout: 400000 }); await page.waitForTimeout(4000); dit('monde prêt');
await page.evaluate(() => {
  const g = window.__game, { ctx, controls: c } = g, O = window.__dec, M = (p) => { const q = O ? O.dehors(p.x, p.y, p.z) : [p.x, p.y, p.z]; return { x: q[0], y: q[1], z: q[2] }; }, F = ctx.fort, att = (ms) => new Promise((r) => setTimeout(r, ms)), vrai = g.post.render, K = ctx.camera; let cam = null, recu = 0, n = 0, ms = 0, pire = 0; g.state.pointerLocked = true;
  const maj = F.rouge.maj; void maj; const s0 = g.net.send.bind(g.net);
  const u = O ? O.taches : ctx.updatables, i = u.findIndex((f) => /fort', e/.test(f.toString()) || /killcam/.test(f.toString()) && /maj\(dt\)/.test(f.toString())); if (i >= 0) { const f = u[i]; u[i] = (dt) => { const t = performance.now(); f(dt); const e = performance.now() - t; ms += e; n++; pire = Math.max(pire, e); }; }
  
  window.__a = {
    att, F, c, ctx, g, mourir: false, noir(on) { g.post.render = on ? () => {} : vrai; },
    async photo(vue = null) { cam = vue; g.post.render = vrai; return new Promise((ok) => { let k = 0; const p = g.post; p.render = (...a) => { const P = K.position.clone(), q = K.quaternion.clone(); let caches = []; if (cam) { cam(K); if (O) { const q = O.dehors(...K.position.toArray()); K.position.set(...q); } K.updateMatrixWorld(true); caches = K.children.filter((o) => o.visible); for (const o of caches) o.visible = false; for (const H of F.rouge.hommes) if (H.h.model) H.h.model.visible = true; } vrai.apply(p, a); const im = ++k > 2 ? g.renderer.domElement.toDataURL('image/jpeg', 0.88) : null; for (const o of caches) o.visible = true; K.position.copy(P); K.quaternion.copy(q); K.updateMatrixWorld(true); if (im) { p.render = () => {}; cam = null; ok(im); } }; }); },
    tape(h, fois = 1) { for (let k = 0; k < fois; k++) h.hitMeshes[0].userData.onHit({ distance: 10, point: h.group.position.clone().setY(M(h.group.position).y + 1.1) }); },
    M, ici: () => (O ?? ctx).playerPos(), vers(q) { const p = M(q); c.setLook(Math.atan2(c.position.x - p.x, c.position.z - p.z), 0); }, get recu() { return recu; }, set recu(v) { recu = v; }, cout: () => `${(ms / Math.max(1, n)).toFixed(2)} ms par image, pire ${pire.toFixed(1)}`,
    vif: () => F.rouge.hommes.filter((H) => H.vivant && H.etat !== 'part'), soldat: () => F.gens.soldats.find((o) => o.posture === 'ronde'),
  };
  F.rouge.envoi = (m) => { recu += m.dmg; if (window.__a.mourir) s0(m); };
});
const f = (code) => page.evaluate(`(async () => { const a = window.__a, { F, c, ctx, g, att } = a, CZ = -262, AX = -195, YB = 496; ${code} })()`);
const photo = async (nom, vue = 'null') => { const s = await f(`return a.photo(${vue})`); fs.writeFileSync(`${OUT}/${nom}.jpg`, Buffer.from(s.split(',')[1], 'base64')); };
const ok = (nom, v, plus = '') => { if (!v) erreurs++; dit(v ? '✔' : '✘', nom, plus); };
const etat = async (nom) => dit(nom, JSON.stringify(await f('return F.rouge.etat')), 'reçu', await f('return a.recu'));
const declencher = "a.noir(true); if (!g.state.weaponEquipped) g.weapon.toggle(true); c.teleport(-254, YB + 0.05, CZ + 1, 1.57); for (let i = 0; i < 100 && !a.soldat(); i++) await att(200); const o = a.soldat(); for (let i = 0; i < 60 && !(o.corps.hitMeshes && ctx.shootables.includes(o.corps.hitMeshes[0])); i++) await att(200); await att(800);";

if (QUOI.includes('tir')) {
  await f(`${declencher} a.noir(false); await att(3000);`); await photo('0-avant'); ok('le factionnaire est une cible', await f('return ctx.shootables.includes(a.soldat().corps.hitMeshes[0])'));
  // de vraies balles : viser, appuyer
  const r = await f("a.noir(true); const o = a.soldat(); for (let i = 0; i < 40 && !F.rouge.actif; i++) { const p = a.M(o.groupe.position); const q = c.position; c.setLook(Math.atan2(q.x - p.x, q.z - p.z), Math.atan2(p.y + 1.15 - q.y - 1.62, Math.hypot(p.x - q.x, p.z - q.z))); await att(60); if (i === 3) document.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })), window.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); await att(80); } document.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); return F.rouge.actif"); ok('de vraies balles déclenchent l’alerte', r);
  if (!r) await f('a.tape(a.soldat().corps, 5)'); await etat('alerte'); ok('lumière, sirène', await f('return F.alerte === 1 && F.sirene === true && F.ecran.titre === "ALERTE ROUGE"')); await f('await att(1500)'); await photo('1-galerie'); await page.screenshot({ path: `${OUT}/1-ecran.jpg`, type: 'jpeg', quality: 85 });
}
if (QUOI.includes('vagues')) {
  await f(`if (!F.rouge.actif) { ${declencher} a.tape(o.corps, 6); } a.noir(true); a.recu = 0;`); for (let i = 0; i < 6; i++) { await f('await att(3000)'); await etat(`+${3 * (i + 1)} s`); if (i === 1 || i === 3) { await f("const H = a.vif().sort((x, y) => x.h.group.position.distanceTo(a.ici()) - y.h.group.position.distanceTo(a.ici()))[0]; if (H) a.vers(H.h.group.position);"); await photo(`2-vague-${i}`); await f('a.noir(true)'); } }
  ok('la garde est là', await f('return a.vif().length >= 3')); ok('ils touchent', await f('return a.recu > 0'));
  await photo('3-soldat', "(k) => { const H = a.vif().sort((x, y) => x.h.group.position.distanceTo(a.ici()) - y.h.group.position.distanceTo(a.ici()))[0]; if (!H) return; const p = H.h.group.position, r = H.h.group.rotation.y; k.position.set(p.x - Math.sin(r + 0.5) * 2.6, p.y + 1.5, p.z - Math.cos(r + 0.5) * 2.6); k.lookAt(p.x, p.y + 1.1, p.z); }");
  // la place, vue de haut
  await f('a.noir(true); c.teleport(AX, YB + 0.05, CZ + 9, 0); await att(9000);'); await etat('place'); await photo('4-place', '(k) => { k.position.set(AX - 13, YB + 7, CZ + 13); k.lookAt(AX, YB + 1, CZ - 4); }');
  await f('a.noir(true); c.teleport(AX, YB + 0.05, -293, 3.14); await att(8000);'); await etat('commande'); await photo('5-commande', '(k) => { k.position.set(AX + 14, YB + 3.2, -291); k.lookAt(AX - 5, YB + 1.5, -312); }');
  await f('a.noir(true); c.teleport(AX + 9, YB + 0.05, -176, 0); await att(9000);'); await etat('hangar'); await photo('6-hangar', '(k) => { k.position.set(AX + 20, YB + 6, -204); k.lookAt(AX - 6, YB + 1, -165); }');
  const v = await f("a.noir(true); let n = 0; for (let i = 0; i < 240 && F.rouge.actif; i++) { for (const H of a.vif()) if (H.vivant) { a.tape(H.h, 5); n++; } await att(500); } return [n, F.rouge.actif, F.rouge.regles.abattus, F.rouge.regles.total]"); ok('la garde entière à terre : fin d’alerte', !v[1] && v[2] >= v[3], v.join(' ')); ok('la lumière revient, l’écran aussi', await f('await att(800); return F.alerte === 0 && !F.sirene && F.ecran.titre === "VEILLE"')); await photo('7-fin');
}
if (QUOI.includes('cache')) {
  await f(`${declencher} a.tape(a.soldat().hors ? F.gens.gens.brindas?.corps ?? a.soldat().corps : o.corps, 6); if (!F.rouge.actif) F.rouge.lancer(); await att(4000); c.teleport(-122, YB + 0.05, -285, 0);`); await etat('au mess'); let fin = false; for (let i = 0; i < 24 && !fin; i++) { fin = await f('await att(3000); return !F.rouge.actif'); if (i % 3 === 0) await etat(`mess +${3 * (i + 1)} s`); } dit('caché au mess :', fin ? 'semés' : 'trouvé'); await f('F.rouge.finir(); await att(500)');
}
if (QUOI.includes('sortie')) { await f(`a.noir(true); c.teleport(-335, 527.35, CZ, 1.57); await att(2500); F.rouge.lancer(); await att(9000);`); await etat('poste de garde'); await photo('8-garde'); await f("a.noir(true); c.teleport(-420, 527.6, CZ, 0); await att(9500)"); ok('dehors : fin d’alerte', await f('return !F.rouge.actif && F.alerte === 0')); }
if (QUOI.includes('histoire')) {
  await f(`a.noir(true); c.teleport(AX, YB + 0.05, -293, 0); await att(3000);`); ok('pendant une scène, rien ne part', await f("const p = F.histoire.scene('relance'); await att(400); const r = F.rouge.lancer(); a.tape(F.gens.gens.brindas.corps, 4); const x = !r && !F.rouge.actif; for (let i = 0; i < 60 && F.histoire.enScene(); i++) { F.gens.passer(); await att(200); } await p; return x"));
  ok('on ne blesse pas le général, mais ça donne l’alerte', await f("await att(500); a.tape(F.gens.gens.brindas.corps, 3); await att(300); return F.rouge.actif && F.gens.gens.brindas.groupe.visible")); const inv = "ctx.interactables.filter((q) => /général/.test(q.label) && q.when()).length"; ok('il ne parle pas pendant', await f(`return ${inv} === 0`)); await f('F.rouge.finir(); await att(300)'); ok('il parle de nouveau après', await f(`return ${inv} === 1`)); ok('la suite de l’histoire est intacte', await f('return F.histoire.etat.etape === 4 && F.badge === 2'));
}
if (QUOI.includes('mort')) {
  await f(`${declencher} F.rouge.finir(); await att(300); F.rouge.lancer(); a.mourir = true; a.recu = 0;`); const m = await f("let r = null; for (let i = 0; i < 180 && !r; i++) { await att(500); const e = document.querySelector('#deathscreen'); if (e && getComputedStyle(e).display !== 'none' && document.querySelector('#death-title')?.textContent) r = document.querySelector('#death-title').textContent; if (!F.rouge.actif) break; } return [r, i0(), F.rouge.actif, F.alerte, a.recu]; function i0() { return F.rouge.regles.t.toFixed(0) + ' s'; }"); dit('mort :', JSON.stringify(m)); ok('la garde finit par m’avoir, l’alerte tombe', !m[2] && m[3] === 0); await page.screenshot({ path: `${OUT}/9-mort.jpg`, type: 'jpeg', quality: 85 });
}
dit('coût', await f('return a.cout()')); dit(erreurs ? `✘ ${erreurs} problème(s)` : '✔ tout est bon'); await b.close(); process.exit(erreurs ? 1 : 0);
