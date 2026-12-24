// EMOTES, ACCROUPI, RADIO, MICRO dans le vrai jeu, au doigt (écran tactile émulé). Ville
// procédurale (lyon-osm.json écarté) : léger. Faux micro, fausse réponse du serveur.
//   node tools/banc-emotes-jeu.mjs [--url=http://localhost:5173] [--out=/tmp/emotes-jeu] [--palier=moyen] [--pc]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const pw = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/emotes-jeu'), PC = process.argv.includes('--pc'); fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const c = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: !PC, isMobile: !PC });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('ERREUR PAGE', e.message));
await p.route('**/lyon-osm.json*', (r) => r.fulfill({ status: 404, body: '' }));
const envois = [];
await p.route('**/api/npc/talk', async (r) => { envois.push(JSON.parse(r.request().postData())); await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ reply: 'Il est vingt-trois heures trente-neuf, mon gone.', voice: 'guide', tts: null }) }); });
await p.addInitScript((q) => {
  localStorage.setItem('lyon_quality', q); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1'); localStorage.setItem('lyon_age16', '1');
  // faux micro : rejoue window.__dit = [[{ t, c, final }…]…] (une liste de résultats par événement)
  window.__ecoutes = 0;
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      window.__ecoutes++;
      const L = window.__dit?.shift() ?? []; let k = 0;
      const pas = () => {
        if (this.fini) return;
        if (k >= L.length) { this.stop(); return; }
        this.onresult?.({ resultIndex: 0, results: L[k++].map((alts) => Object.assign(alts.map((x) => ({ transcript: x.t, confidence: x.c ?? 0 })), { isFinal: !!alts[0].final })) });
        setTimeout(pas, 120);
      };
      setTimeout(pas, 120);
    }
    stop() { if (!this.fini) { this.fini = true; setTimeout(() => this.onend?.(), 30); } }
    abort() { this.fini = true; }
  };
}, arg('palier', 'moyen'));
await p.goto(`${arg('url', 'http://localhost:5173')}/?debug&nocadre&voixtest&meteo=clair`, { timeout: 120000 });
await p.fill('input[placeholder="Ton pseudo"]', 'gestes' + (Date.now() % 10000));
await p.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await p.waitForFunction(() => window.__game?.ctx.emotes && window.__game.remotes && (window.__etapes ?? []).some((e) => e[0] === 'Première image'), null, { timeout: 280000 });
await p.waitForTimeout(3000);
const J = (nom, v) => console.log(nom.padEnd(22), JSON.stringify(v));
const photo = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const dire = (fn, a) => p.evaluate(fn, a);
await dire(() => { globalThis.__forcePhase = 0.2; const g = window.__game, q = g.ctx.pois.find((x) => x.id === 'roi') ?? { x: 0, z: 0 }; g.controls.teleport(q.x + 26, g.ctx.terrainHeight(q.x + 26, q.z + 18) + 0.1, q.z + 18, 0); });
await p.waitForTimeout(2500);
await photo('1-ecran');
if (!PC) {
  // --- accroupi au doigt, vite
  const tap = (s) => p.locator(s).dispatchEvent('touchstart', { touches: [], changedTouches: [], targetTouches: [] });
  J('BAS visible', await dire(() => { const r = document.querySelector('#tb-bas').getBoundingClientRect(), s = document.querySelector('#tb-jump').getBoundingClientRect(), k = document.querySelector('#tb-stamp').getBoundingClientRect(); return { bas: [r.x | 0, r.y | 0, r.width | 0], saut: [s.x | 0, s.y | 0, s.width | 0], tampon: k.width | 0 }; }));
  const suite = [];
  for (let i = 0; i < 6; i++) { await tap('#tb-bas'); await p.waitForTimeout(260); suite.push(await dire(() => [window.__game.controls.crouched, window.__game.controls.netState().cr ?? 0])); }
  J('BAS × 6', suite);
}
// --- la roue
if (PC) await p.keyboard.press('Digit3'); else await p.evaluate(() => { const e = document.querySelector('#tb-emote'), t = new Touch({ identifier: 5, target: e, clientX: 700, clientY: 250 }); e.dispatchEvent(new TouchEvent('touchstart', { changedTouches: [t], touches: [t], cancelable: true, bubbles: true })); const u = new Touch({ identifier: 5, target: e, clientX: 660, clientY: 300 }); e.dispatchEvent(new TouchEvent('touchmove', { changedTouches: [u], touches: [u], cancelable: true, bubbles: true })); });
await p.waitForTimeout(500);
J('roue', await dire(() => ({ ouverte: window.__game.ctx.emotes.roue.ouverte, choix: window.__game.ctx.emotes.roue.choix })));
await photo('2-roue');
if (PC) await p.keyboard.press('Digit7'); else await p.evaluate(() => { const e = document.querySelector('#tb-emote'), t = new Touch({ identifier: 5, target: e, clientX: 660, clientY: 300 }); e.dispatchEvent(new TouchEvent('touchend', { changedTouches: [t], touches: [], cancelable: true, bubbles: true })); });
await p.waitForTimeout(700);
J('geste', await dire(() => ({ e: window.__game.ctx.emotes.enCours?.id, em: window.__game.controls.netState().em })));
await p.waitForTimeout(12000); // (corps et captures se chargent)
await photo('3-geste-de-dos');
// le regard tourne, pas le corps
J('corps fixe', await dire(async () => { const g = window.__game, a = g.controls.netState().ry; g.controls.setLook(g.controls.yaw + 2.4, -0.1); await new Promise((r) => setTimeout(r, 900)); return [a, g.controls.netState().ry, +g.controls.yaw.toFixed(2)]; }));
await photo('4-geste-de-face');
await dire(() => window.__game.ctx.emotes.jouer(4)); await p.waitForTimeout(700); await photo('5-doigt');
J('fin du doigt', await (async () => { await p.waitForTimeout(2600); return dire(() => [window.__game.ctx.emotes.enCours?.id ?? null, window.__game.controls.netState().em ?? 0, window.__game.ctx.selfPose]); })());
await dire(() => window.__game.ctx.emotes.jouer(6)); await p.waitForTimeout(1500);
await dire(() => window.__game.controls.setTouchMove(1, 0)); await p.waitForTimeout(700);
J('bouger arrête', await dire(() => { const r = [window.__game.ctx.emotes.enCours?.id ?? null, window.__game.controls.netState().em ?? 0]; window.__game.controls.setTouchMove(0, 0); return r; }));
// --- les autres joueurs : quatre gestes, à 4 m et à 25 m
await dire(async () => {
  const net = await import('/src/net.js'), g = window.__game, q = g.controls.position, y = g.controls.yaw = undefined ?? g.controls.yaw;
  g.controls.setLook(0, -0.02);
  const gestes = [4, 6, 7, 2, 4], pos = [[-2.6, -4.2], [-0.9, -4.4], [1, -4.6], [2.7, -4.2], [0.4, -22]];
  gestes.forEach((_, i) => net.inject({ t: 'pjoin', id: 9001 + i, name: ['Gone', 'Fenotte', 'Momo69', 'Jojo', 'Loin'][i], p: [q.x + pos[i][0], q.y, q.z + pos[i][1]], ry: Math.PI }));
  window.__autres = setInterval(() => net.inject({ t: 'states', s: gestes.map((em, i) => [9001 + i, q.x + pos[i][0], g.ctx.terrainHeight(q.x + pos[i][0], q.z + pos[i][1]), q.z + pos[i][1], Math.PI + (i === 0 ? -0.3 : i === 3 ? 0.3 : 0), 0, 0, 0, 0, 0, 0, 0, i === 0 ? 1 : 0, 0, 0, 0, 0, 0, 0, (Math.floor(performance.now() / 3200) & 1 ? 16 : 0) + em]) }), 90);
});
await p.waitForTimeout(16000);
await photo('6-les-autres');
J('chez les autres', await dire(() => { const g = window.__game; return [9001, 9002, 9003, 9004].map((id) => { const h = g.remotes.getHuman(id); return [h.isAvatar ? 'avatar' : 'sculpté', h.group.userData.emote]; }); }));
// (une photo peut tomber sur un temps mort de la danse : amplitude des mains sur 4 s, en cm)
J('mains en mouvement', await dire(async () => {
  const g = window.__game, M = [9001, 9002, 9003, 9004].map((id) => { const o = g.remotes.getHuman(id).group, l = []; o.traverse((b) => { if (/^Bip01_[LR]_Hand$/.test(b.name)) l.push([b, [1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]); }); return l; });
  for (let i = 0; i < 80; i++) { for (const l of M) for (const [b, lo, hi] of l) { const e = b.matrixWorld.elements; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e[12 + k]); hi[k] = Math.max(hi[k], e[12 + k]); } } await new Promise((r) => setTimeout(r, 50)); }
  return M.map((l) => Math.round(100 * Math.max(...l.map(([, lo, hi]) => Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])))));
}));
await dire(() => clearInterval(window.__autres));
// --- la radio
await dire(async () => {
  const g = window.__game, M = await import('/src/world/carModels.js'), S = M.carSpec('coupe'), q = g.controls.position;
  const car = { heading: 0, speed: 0, thirdPerson: true, kind: 'coupe', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2, halfW: S.W / 2, eye: M.carEye('coupe'), rig: M.takeSharedRig(g.ctx.scene, 'coupe', 0xb03030) };
  window.__voiture = car; window.__ancre = { position: g.camera.position.clone().set(q.x + 9, q.y, q.z + 6) };
  g.ctx.startDrive(car, window.__ancre);
});
await p.waitForTimeout(3000);
const radio = () => dire(() => ({ ...window.__game.ctx.radios.etat, sucre: undefined, auto: undefined, lieu: undefined, moi: undefined, hud: document.getElementById('radio-hud').innerText.replace(/\n+/g, ' | '), garde: [localStorage.getItem('lyon_radio'), localStorage.getItem('lyon_radio_avant')] }));
const appui = async (ms) => { if (PC) { await p.keyboard.down('KeyB'); await p.waitForTimeout(ms); await p.keyboard.up('KeyB'); } else { await p.locator('#tb-autoradio').dispatchEvent('touchstart'); await p.waitForTimeout(ms); await p.locator('#tb-autoradio').dispatchEvent('touchend'); } await p.waitForTimeout(700); };
J('au volant', await radio());
await appui(80); J('appui bref', await radio()); await photo('7-radio');
await appui(700); J('appui long', await radio()); await photo('8-radio-coupee');
await appui(80); J('appui bref (rallume)', await radio());
if (!PC) { await p.locator('#radio-hud button').tap(); await p.waitForTimeout(500); J('bouton du bandeau', await radio()); }
await dire(() => { const g = window.__game; g.ctx.stopDrive(window.__voiture, window.__ancre); });
// --- le micro : phrase d'Android répétée, coupée en deux, mal entendue
await dire(() => {
  const g = window.__game; g.state.age16 = true;
  const m = (t, c, final) => ({ t, c, final });
  window.__dit = [
    [[[m('je voudrais')]], [[m('je voudrais', 0, true)], [m('je voudrais aller à', 0.8, true), m('je voudrais allez a', 0.4, true)]]],
    [[[m('four vierge')]], [[m('four vierge', 0.8, true), m('fourrière', 0.7, true)]]],
  ];
  g.ctx.talkTo('guide', { title: 'Lucie', emoji: '🧭' });
});
await p.waitForTimeout(16000);
J('envoyé au serveur', envois.map((e) => ({ message: e.message, micro: e.micro, autres: e.autres })));
J('écoutes', await dire(() => [window.__ecoutes, document.querySelector('#talk-voix')?.innerText.replace(/\n+/g, ' | ')]));
await photo('9-voix');
await b.close();
