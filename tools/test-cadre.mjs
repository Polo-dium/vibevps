// node --test tools/test-cadre.mjs — le cadre (client/public/monde.html) ne reste pas en cache, et sa version suit celle que le jeu attend
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('le jeu et le cadre parlent de la même version', () => { const a = /window\.CADRE = (\d+)/.exec(lire('client/public/monde.html')), b = /CADRE_ATTENDU = (\d+)/.exec(lire('client/src/cadre.js')); assert.ok(a && b); assert.equal(a[1], b[1]); });
test('aucune page .html servie pour un an', () => { const s = lire('server/src/index.js'); assert.match(s, /filePath\.endsWith\('\.html'\)\) \{[^}]*no-cache/); });
test('un monde sur deux est servi isolé', () => { assert.match(lire('server/src/index.js'), /iso === '1'\) res\.setHeader\('Document-Isolation-Policy'/); assert.match(lire('client/public/monde.html'), /!visible\.isole/); });
