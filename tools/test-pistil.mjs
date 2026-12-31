import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { aFleur } from '../shared/foret-quete.js';
test('Pistil-Pop : gagné en cueillant la fleur, gardé pour toujours, jamais avant', () => {
  assert.equal(aFleur(null), false); assert.equal(aFleur('n’importe quoi'), false); assert.equal(aFleur(JSON.stringify({ v: 1, e: 4, arme: 1 })), false);
  assert.equal(aFleur(JSON.stringify({ v: 1, e: 5, arme: 2 })), true); assert.equal(aFleur(JSON.stringify({ v: 1, e: 0, arme: 0, libre: 1 })), true, 'quête refaite : il reste');
});
test('Pistil-Pop : aucun dégât, aucun délit, absent de l’arène', () => {
  const w = readFileSync(new URL('../client/src/player/weapon.js', import.meta.url), 'utf8'), a = readFileSync(new URL('../client/src/world/arenaMatch.js', import.meta.url), 'utf8'), p = readFileSync(new URL('../client/src/world/pistil.js', import.meta.url), 'utf8');
  assert.match(w, /pistil: \{ nom: 'Pistil-Pop'[^}]*dmg: 0[^}]*fleur: true/); assert.ok(w.indexOf('if (spec.fleur) { mainEnd = end; onFleur?.(muzzle.toArray(), end.toArray(), hit.object); break; }') < w.indexOf('hitObjects.add(hit.object)'), 'la fleur sort avant onHit');
  assert.ok(!/pistil/.test(a)); assert.ok(!/onHit|riposte|\bouch\b/.test(p));
});
