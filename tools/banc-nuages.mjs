// Mer de nuages seule (Vite sur 5173) : node tools/banc-nuages.mjs → /tmp/nuages/*.jpg
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('console', (m) => /error|THREE/i.test(m.text()) && console.log(m.text().slice(0, 800))); p.on('pageerror', (e) => console.log(e.message));
await p.goto('http://127.0.0.1:5173/banc-nuages.html'); await p.waitForFunction(() => window.pret); fs.mkdirSync('/tmp/nuages', { recursive: true });
const soir = { sun: [-0.9, 0.12, 0.2], lum: [1, 0.72, 0.5], ombre: [0.36, 0.38, 0.55], loin: [0.85, 0.62, 0.55], ciel: 0x4a6a9c };
const V = { rase: { y: 2480, tan: -0.05 }, dessus: { y: 2800, tan: -0.15 }, haut: { y: 4500, tan: -0.35 }, tres: { y: 9000, tan: -0.6 }, trous: { y: 3600, tan: -0.4, c: 0.62 }, soir: { y: 3200, tan: -0.2, cap: 1.3, ...soir }, dessous: { y: 1500, tan: 0.3 }, nuit: { y: 3500, tan: -0.25, lum: [0.16, 0.17, 0.2], ombre: [0.05, 0.06, 0.09], loin: [0.03, 0.04, 0.07], ciel: 0x05070d } };
for (const [k, v] of Object.entries(V)) fs.writeFileSync(`/tmp/nuages/${k}.jpg`, Buffer.from((await p.evaluate((a) => window.vue(a), v)).split(',')[1], 'base64')); await b.close();
