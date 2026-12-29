// « Tout télécharger » : ce qu'il reste à prendre, et dans quel ordre — node --test tools/test-telecharger.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const { resteAPrendre, estMusique } = await import('../client/src/ui/telecharger.js');
const L = [['/radios/a.mp3', 900], ['/avatars/x.glb', 500], ['/music/b.mp3', 100], ['/voix/v.mp3', 20], ['/assets/main-1.js', 300]];
test('sans la musique : ni radios ni album, les petits d’abord', () => assert.deepEqual(resteAPrendre(L, new Set(), false).map(([f]) => f), ['/voix/v.mp3', '/assets/main-1.js', '/avatars/x.glb']));
test('avec la musique : elle passe en dernier', () => assert.deepEqual(resteAPrendre(L, new Set(['/voix/v.mp3']), true).map(([f]) => f), ['/assets/main-1.js', '/avatars/x.glb', '/music/b.mp3', '/radios/a.mp3']));
test('ce qui est pris n’est pas repris', () => { assert.equal(resteAPrendre(L, new Set(L.map(([f]) => f)), true).length, 0); assert.ok(estMusique('/radios/a.mp3') && !estMusique('/voix/radios.mp3')); });
