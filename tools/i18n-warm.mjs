#!/usr/bin/env node
// Pré-traduit l'interface (version anglaise) sur le VPS, une fois, pour que
// les premiers joueurs anglophones n'attendent pas : extrait les textes
// français du client (littéraux, morceaux de gabarits HTML), les passe par
// server/src/i18n.js (Claude Haiku, ANTHROPIC_API_KEY du .env) et les range
// en base. Relançable : seuls les textes inconnus partent.
//   node tools/i18n-warm.mjs            (tout client/src)
//   node tools/i18n-warm.mjs --dry      (compte seulement)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
await import(path.join(ROOT, 'server/src/env.js'));
const { translate, dictionary } = await import(path.join(ROOT, 'server/src/i18n.js'));

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (f.name !== 'builtin') walk(p); } else if (p.endsWith('.js')) files.push(p);
  }
})(path.join(ROOT, 'client/src'));

const texts = new Set();
const FR = /[a-zàâçéèêëîïôûùüÿœ]{2}/i;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|"((?:[^"\\\n]|\\.)*)"/g)) {
    const lit = (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\'/g, "'").replace(/\\n/g, ' ');
    if (!/[éèàçêùûôîœ]|\b(le|la|les|des|du|tu|ton|ta|pour|avec|une|est|et|pas|au|sur)\b/i.test(lit)) continue;
    // morceaux de texte entre balises et ${…}
    for (const piece of lit.split(/<[^>]*>|\$\{[^}]*\}/)) {
      const t = piece.replace(/\s+/g, ' ').trim();
      if (t.length < 3 || t.length > 400 || !FR.test(t) || /^[\w.-]+$/.test(t) && !/\s/.test(t) && t.length < 5) continue;
      if (/[{};=]|=>|\bconst\b|\bfunction\b/.test(t)) continue; // du code, pas du texte
      let n = 0;
      texts.add(t.replace(/\d+(?:[.,]\d+)?/g, () => `{${n++}}`));
    }
  }
}
const known = dictionary('en');
const todo = [...texts].filter((t) => !(t in known));
console.log(`${texts.size} textes, ${todo.length} à traduire`);
if (process.argv.includes('--dry')) process.exit(0);
let done = 0;
for (let i = 0; i < todo.length; i += 40) {
  const out = await translate('en', todo.slice(i, i + 40), `warm-${i}`);
  done += Object.keys(out).length;
  process.stdout.write(`\r${done} / ${todo.length}`);
}
console.log('\nTerminé.');
process.exit(0);
