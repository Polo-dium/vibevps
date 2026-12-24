// EMOTES SUR UN BANC À FOND UNI (page légère, sans la ville) : une planche par
// personnage, chaque geste de face, de dos ou de trois quarts, images datées.
//   node tools/banc-emotes.mjs [--url=http://localhost:5173] [--out=/tmp/emotes]
//     [--noms=military_male_02,female_adult_01] [--gestes=doigt,assis] [--angle=0.5] [--plage=2.8,3.3] [--sculpte]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const pw = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/emotes'); fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 300 } });
p.on('pageerror', (e) => console.log('ERREUR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 200)); });
await p.goto(`${arg('url', 'http://localhost:5173')}/labo.html`);
for (const nom of arg('noms', 'military_male_02,female_adult_01').split(',')) {
  const u = await p.evaluate(async ({ nom, liste, angle, sculpte, plage }) => {
    let T = 1000; performance.now = () => T;
    const A = await import('/src/world/avatars.js'), H = await import('/src/world/human.js');
    const txt = await (await fetch('/src/world/avatars.js')).text();
    const THREE = await import(txt.match(/from "([^"]*three\.js[^"]*)"/)[1]);
    const { EMOTES, suivant } = await import(txt.match(/from "([^"]*shared\/emotes\.js[^"]*)"/)[1]);
    const W = 300, L = 340, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setSize(W, L);
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0xb9c3cc);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8377, 2.2)); const so = new THREE.DirectionalLight(0xfff0dd, 2.4); so.position.set(2, 4, -3); sc.add(so);
    const sol = new THREE.Mesh(new THREE.CircleGeometry(3, 40), new THREE.MeshLambertMaterial({ color: 0x8d9299 })); sol.rotation.x = -Math.PI / 2; sc.add(sol);
    const cam = new THREE.PerspectiveCamera(38, W / L, 0.05, 50);
    let av;
    if (sculpte) { av = H.buildHuman({ shirt: 0x7a3b2e, pants: 0x2b3442 }); const { poseSculpte } = await import('/src/world/emotesPose.js'); const a0 = av.animate; av.animate = (t, v) => { a0(t, v); poseSculpte(av, av.group.userData.emote | 0, T); }; }
    else av = await A.buildAvatar(nom);
    sc.add(av.group);
    const gestes = liste ? EMOTES.map((e, i) => i).filter((i) => i && liste.includes(EMOTES[i].id)) : EMOTES.map((_, i) => i).slice(1);
    const N = 5, c = document.createElement('canvas'); c.width = W * (N + 1); c.height = L * gestes.length; const g = c.getContext('2d');
    let em = 0;
    for (const [j, k] of gestes.entries()) {
      av.group.userData.emote = em = suivant(k, em);
      av.animate(0, 0);
      await new Promise((ok) => setTimeout(ok, j ? 50 : 1500)); // (première fois : fichier des captures)
      const D = EMOTES[k].duree || 6, [d0, d1] = plage ?? [0, D]; // --plage=2.8,3.3 : zoom sur un passage
      
      const t0 = T;
      for (let i = 0; i <= N; i++) {
        const but = t0 + 1000 * (d0 + (d1 - d0) * (i + 0.6) / (N + 1));
        while (T < but) { T += 33; av.animate(T / 1000 * 3, 0); }
        const an = i === N ? Math.PI : angle; // dernière image : vue de dos
        cam.position.set(-Math.sin(an) * 3.6, 1.35, -Math.cos(an) * 3.6); cam.lookAt(0, 0.98, 0);
        r.render(sc, cam); g.drawImage(r.domElement, i * W, j * L);
        g.fillStyle = '#000a'; g.fillRect(i * W, j * L, 150, 18); g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(`${EMOTES[k].id} ${((T - t0) / 1000).toFixed(1)} s`, i * W + 5, j * L + 13);
      }
      av.group.userData.emote = 0; for (let q = 0; q < 25; q++) { T += 33; av.animate(0, 0); }
    }
    r.dispose();
    return c.toDataURL('image/jpeg', 0.85);
  }, { nom, liste: arg('gestes', '') && arg('gestes').split(','), angle: Number(arg('angle', 0.5)), sculpte: process.argv.includes('--sculpte'), plage: arg('plage') ? arg('plage').split(',').map(Number) : null });
  fs.writeFileSync(`${OUT}/${process.argv.includes('--sculpte') ? 'sculpte' : nom}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
  console.log(nom, 'ok');
}
await b.close();
