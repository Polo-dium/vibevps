// Banc de la SALLE D'ARCADE seule, sans la ville (léger) : Jean-Mi, son écran, ses réponses, le mur des pionniers.
//   serveur Vite d'abord ; node tools/banc-salle.mjs <dossier> [--url=http://127.0.0.1:5173] [--palier=moyen] [--essai=1] → images + relevé
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, OUT = process.argv[2] ?? '/tmp', URL_JEU = opt('url', 'http://127.0.0.1:5173'), palier = opt('palier', 'moyen');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 800, height: 500 } });
p.on('pageerror', (e) => console.log('ERR', e.stack?.slice(0, 500))); p.on('console', (m) => { if (/rror|Jean|pionnier/.test(m.text())) console.log(m.text().slice(0, 400)); });
// faux serveur : la liste et les tags
const T = Date.UTC(2026, 11, 23), TAG = (h, t) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><g fill="none" stroke-linecap="round" stroke-width="22"><path stroke="hsl(${h} 90% 55%)" d="M40 170 C60 60 110 60 110 160 S170 60 214 96"/></g><text x="128" y="215" font-size="56" font-family="Impact" text-anchor="middle" fill="hsl(${h + 60} 90% 60%)" stroke="#111" stroke-width="3">${t}</text></svg>`).toString('base64')}`;
const NOMS = ['Polo', 'Kévin69', 'LaFenotte', 'Marcus', 'Zoé', 'Gnafron_du_38', 'MiniGone', 'Bastien', 'Clémence', 'Titi', 'Yacine', 'Lou', 'Oscar', 'Nina'], N = Number(opt('n', 7));
const liste = NOMS.slice(0, N).map((nom, i) => ({ nom, depuis: T + i * 3e7, n: 1 + (i % 3), idee: i % 3 === 0 ? ['Un tramway qu’on peut conduire soi-même', 'Des courses de VTT dans les traboules', 'Tisser la soie chez les canuts', 'Voir les arbres en fleurs'][(i / 3) % 4] : null, tag: i % 4 === 1 ? `t${i}` : null }));
await p.route('**/api/**', (r) => { const u = r.request().url(); r.fulfill({ json: /pionniers\/tag/.test(u) ? { image: TAG(Number(u.match(/t(\d+)$/)?.[1]) * 67, 'GONE') } : /pionniers/.test(u) ? { liste } : /npc\/status/.test(u) ? { ai: false } : {} }); });
await p.addInitScript((q) => { localStorage.setItem('lyon_quality', q); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_talk_compact', '0'); }, palier);
await p.goto(`${URL_JEU}/src/player/weaponModels.js`);
const r = await p.evaluate(async ({ essai }) => {
  const TH = await import('/@id/three'); await import('/src/render/atmosphere.js'); const { state } = await import('/src/state.js'), { buildArcade } = await import('/src/world/arcade.js'), { cullAvatars } = await import('/src/world/avatars.js');
  document.body.replaceChildren(); { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/src/ui/styles.css?direct'; document.head.append(l); }
  const L = 800, H = 500, R = new TH.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(L, H); R.toneMapping = TH.ACESFilmicToneMapping; document.body.append(R.domElement);
  const scene = new TH.Scene(); scene.background = new TH.Color(0x9fb6c8); scene.fog = new TH.FogExp2(0xbfd0e2, 0.0006); const he = new TH.HemisphereLight(0xdfe8f5, 0x8a8478, 1.5), s = new TH.DirectionalLight(0xfff0dc, 2.4); s.position.set(-8, 14, 20); scene.add(he, s);
  scene.add(new TH.Mesh(new TH.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new TH.MeshLambertMaterial({ color: 0xa88a6c })));
  const cam = new TH.PerspectiveCamera(70, L / H, 0.05, 300); scene.add(cam); const pos = new TH.Vector3(0, 0, 0), notes = [], V = {}, out = {}, vus = [];
  const add = { colliders: [], push(b) { this.colliders.push(b); } };
  const ctx = { scene, camera: cam, updatables: [], interactables: [], pois: [{ id: 'basilique', nom: 'Basilique de Fourvière', emoji: '⛪', x: -900, z: -200 }], colliders: add.colliders, taggables: [], shootables: [], env: { night: 0 }, playerPos: () => pos, terrainHeight: () => 0, notify: (t) => notes.push(t), setLook() {}, nomTouche: (c) => ({ KeyW: 'Z', KeyA: 'Q', KeyM: ',' }[c] ?? c.replace('Key', '')), ouvrirCommandes: (q) => vus.push(`menu ${q}`), ouvrirCarte: () => vus.push('carte'), guide: { go: (o) => vus.push(`guide ${o.label}`) }, idees: { open: (k) => vus.push(`idees ${k}`) } };
  state.auth = { name: 'Banc', token: 'x' }; const A = buildArcade(ctx, { onIdees: (k) => vus.push(`panneau ${k}`) }), M = ctx.arcadeRepere.monde; await A.pionniers.relire();
  const { createTalk } = await import('/src/ui/talk.js'); createTalk(ctx); A.syncMachines(state.games ?? []);
  const pas = async (sec) => { for (let t = 0; t < sec; t += 0.05) { for (const f of ctx.updatables) f(0.05); cullAvatars(cam, 130, 2); await new Promise((f) => setTimeout(f, 6)); } };
  const photo = (n, a, v, f = 60) => { const [x, z] = M(a[0], a[2]), [u, w] = M(v[0], v[2]); cam.position.set(x, a[1], z); cam.lookAt(u, v[1], w); cam.fov = f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); scene.updateMatrixWorld(); cullAvatars(cam, 130, 2); R.render(scene, cam); V[n] = R.domElement.toDataURL('image/jpeg', 0.9); return [R.info.render.calls, R.info.render.triangles]; };
  const place = (x, z) => { const [a, c] = M(x, z); pos.set(a, 0, c); cam.position.set(a, 1.62, c); };
  place(-4.6, 6.2); await pas(1); for (let i = 0; i < 60 && !A.geek.av; i++) { await new Promise((f) => setTimeout(f, 400)); } await pas(3); const fig = () => { for (let i = 0; i < 40; i++) for (const f of ctx.updatables) f(0.05); };
  out.avatar = !!A.geek.av; await new Promise((f) => setTimeout(f, 2500)); out.video = [A.geek.video?.readyState, A.geek.video?.currentTime, A.geek.video?.currentSrc];
  photo('entree', [1.5, 1.65, 8.0], [-6.5, 1.1, 6.9], 62); photo('epaule', [-5.1, 1.75, 6.5], [-7.6, 0.95, 7.5], 52); photo('profil', [-6.5, 1.35, 5.4], [-6.75, 0.95, 7.4], 48); photo('mains', [-6.95, 1.35, 6.75], [-7.3, 0.78, 7.45], 50); photo('visage', [-7.3, 1.3, 6.95], [-6.82, 1.24, 7.45], 32); photo('ecran', [-6.75, 1.25, 7.5], [-7.6, 1.03, 7.49], 45);
  if (!essai) {
    out.compte = { nuit: 0 }; ctx.env.night = 0; await pas(0.2);
    out.mur = photo('mur', [18.8, 1.65, 15.5], [20.6, 1.8, 8.5], 50); photo('facade', [6, 2.2, 27], [9, 3.2, 8], 62); photo('dos', [21.2, 1.65, 3.2], [21.2, 1.75, 8.5], 62);
    he.intensity = 0.25; s.intensity = 0.15; scene.background.set(0x0c1322); ctx.env.night = 1; await pas(0.2); photo('murnuit', [18.8, 1.65, 15.5], [20.6, 1.8, 8.5], 50); he.intensity = 1.5; s.intensity = 2.4; ctx.env.night = 0; scene.background.set(0x9fb6c8);
    // on lui parle : boutons, question tapée, fiche, bouton d'action, inconnu
    const E = ctx.interactables.find((i) => /vieux de la salle/.test(i.label)), el = document.getElementById('talk'), dit = (t) => { const i = document.querySelector('.talk-form input'); i.value = t; i.form.dispatchEvent(new Event('submit', { cancelable: true })); }, lignes = () => [...document.querySelectorAll('.talk-line')].slice(-3).map((q) => q.innerText);
    E.action(); out.ouvert = !el.classList.contains('hidden'); out.boutons = [...document.querySelectorAll('.talk-acts button')].map((q) => q.textContent); await pas(2.2); photo('retourne', [-5.3, 1.45, 6.6], [-6.7, 1.15, 7.45], 34);
    document.querySelectorAll('.talk-acts button')[0].click(); out.commandes = lignes(); dit('ça rame !'); out.rame = lignes(); dit('où est la basilique ?'); out.lieu = lignes(); await new Promise((f) => setTimeout(f, 60)); V.x = null; out.form = !document.querySelector('.talk-form').classList.contains('hidden');
    out.html = true; window.__suite = async () => { document.querySelector('.fiche:last-child button, .talk-line:last-child button')?.click(); await new Promise((f) => setTimeout(f, 80)); const o = { vus: [...vus], ferme: el.classList.contains('hidden') }; E.action(); dit('quel temps fait-il ?'); o.inconnu = lignes(); ctx.finCauserie(); await pas(1.5); const m = ctx.interactables.find((i) => /noms des premiers/.test(i.label)); m.action(); o.liste = document.querySelector('.pedalo-choix')?.innerText; o.notes = notes; o.interdit = [[10, 3, 9.2], [21, 2, 8.8], [0, 1.5, 0], [30, 2, 9]].map(([x, y, z]) => { const [a, c] = M(x, z); return ctx.tagInterdit(a, y, c); }); return o; };
  }
  delete V.x; return { out, V };
}, { essai: opt('essai', '') }).catch((e) => ({ err: String(e.stack ?? e).slice(0, 900) }));
for (const [n, u] of Object.entries(r.V ?? {})) fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log(JSON.stringify(r.out ?? r, null, 1));
if (r.out?.html) { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/causette.png` }); console.log(JSON.stringify(await p.evaluate(() => window.__suite()), null, 1)); await p.screenshot({ path: `${OUT}/liste.png` }); }
await b.close();
