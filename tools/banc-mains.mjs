// Banc des mains : node tools/banc-mains.mjs [ak,pompe,marteau@0.45@1…] (arme@instant du coup@numéro) [dossier] [soldat|garde_royal|poilu|non] [l : main gauche au centre]
// → /tmp/mains/<arme>.jpg (4 vues ; serveur Vite sur 5173)
import { execSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const OU = process.argv[3] ?? '/tmp/mains';
const nav = await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await nav.newPage({ viewport: { width: 1200, height: 900 } });
p.on('console', (m) => /^tour/.test(m.text()) && console.log(m.text()));
p.on('pageerror', (e) => console.log('ERREUR', e.message));
await p.goto(`http://localhost:${process.env.PORT_VITE ?? 5173}/banc-mains.html?qui=${process.argv[4] ?? 'soldat'}`, { timeout: 120000 });
await p.waitForFunction(() => window.pret, null, { timeout: 120000 });
fs.mkdirSync(OU, { recursive: true });
for (const a of (process.argv[2] ?? 'ak,pompe,marteau,baton').split(',')) {
  const [id, t, n] = a.split('@');
  const u = await p.evaluate(async ([id, t, n, cote]) => { window.__mainsLog = 1; window.cote = cote; await window.montrer(id, t == null ? null : +t, +(n ?? 0)); return document.getElementById('c').toDataURL('image/jpeg', 0.88); }, [id, t, n, process.argv[5] ?? 'r']);
  fs.writeFileSync(`${OU}/${a}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
}
await nav.close();
