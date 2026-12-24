// Banc du bouchon : la salle de Dédé seule (client/banc-repas.html), images datées du repas.
//   node tools/banc-repas.mjs [--url=http://localhost:5173] [--out=/tmp/repas] [--palier=moyen|bas] [--seul=lampe,table]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/repas'), URL_ = arg('url', 'http://localhost:5173'), seul = arg('seul', '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 980, height: 620 } });
page.on('pageerror', (e) => console.log('ERREUR', e.message)); page.on('console', (m) => { if (m.type() === 'error' || /annonce/.test(m.text())) console.log(m.text().slice(0, 300)); });
await page.goto(`${URL_}/banc-repas.html?palier=${arg('palier', 'moyen')}${process.argv.includes('--nuit') ? '&nuit' : ''}`, { timeout: 150000 });
await page.waitForFunction(() => window.pret && window.ctx.repas, null, { timeout: 60000 });
if (arg('palier', 'moyen') !== 'bas') await page.waitForFunction(() => !!window.R.patron.userData.avatar, null, { timeout: 90000 }).catch(() => console.log('avatar de Dédé absent'));
const photo = async (nom) => { if (seul.length && !seul.includes(nom)) return; fs.writeFileSync(`${OUT}/${nom}.jpg`, Buffer.from((await page.evaluate(() => window.image())).split(',')[1], 'base64')); console.log('✔', nom, JSON.stringify(await page.evaluate(() => window.ctx.repas.etat))); };
const ev = (f, ...a) => page.evaluate(f, ...a);
const u2 = (u, w) => ev(([u, w]) => window.R.monde(u, w), [u, w]);
const [lx, lz] = await u2(6.9, 5.6), [zx, zz] = await u2(7.3, 7);
await ev(([x, z, X, Z]) => { window.oeil(x, 1.75, z, Math.atan2(x - X, z - Z), 0.22); window.pas(0.3); }, [lx, lz, zx, zz]);
await photo('lampe');
const [cx, cz] = await u2(5.1, 6.1), [vx, vz] = await u2(5.1, 6.65);
await ev(([x, z, X, Z]) => { window.oeil(x, 1.75, z, Math.atan2(x - X, z - Z), -0.75); window.pas(0.3); }, [cx, cz, vx, vz]);
await photo('comptoir');
await ev(() => { window.ctx.repas.remettre(); window.ctx.repas.asseoir(0); window.pas(0.5); });
await photo('table');
for (const [s, n] of [[4.5, 'commande'], [9, 'passe'], [5, 'arrive'], [4, 'pose']]) { await ev((s) => window.pas(s), s); await photo(n); }
const geste = async (quoi, duree, temps) => { await ev((q) => window.ctx.repas.figer(q, 0), quoi); let t0 = 0; for (const t of temps) { await ev((s) => window.pas(s), (t - t0) * duree); t0 = t; await photo(`${quoi}-${t}`); } };
await geste('mange', 2.7, [0.24, 0.32, 0.5, 0.7]);
await ev(() => { window.pas(2); window.ctx.repas.rouge(); });
for (let i = 0; i < 60 && !(await ev(() => window.ctx.repas.etat.verse)); i++) await ev(() => window.pas(0.5));
await ev(() => window.pas(0.6)); await photo('verse-1');
await ev(() => window.pas(1.1)); await photo('verse-2');
await ev(() => window.pas(5)); await photo('servi');
await geste('boit', 3, [0.3, 0.5]);
await ev(() => window.pas(60, 1 / 15)); await photo('plus-tard');
await ev(() => { window.ctx.repas.lever(); window.pas(20, 1 / 15); }); await photo('parti');
await b.close();
