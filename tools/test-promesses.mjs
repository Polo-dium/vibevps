import test from 'node:test'; import assert from 'node:assert/strict';
import { A_PIED, consigneVrai, lireVrai, promet, tenir } from '../shared/promesses.js';
const L = [{ nom: 'Longue traboule & Tour Rose', m: 180 }, { nom: 'Basilique de Fourvière', m: 900 }], dire = (t, marche = true, l = L, en = false) => tenir(lireVrai(t, l, marche), l, marche, en, 0);
test('ce que Léa avait dit à Polo ne peut plus sortir tel quel', () => {
  const a = dire('Allez, c’est parti alors ! Suis-moi, on passe par la rue, et fais gaffe aux pavés glissants. On va se perdre ensemble, comme d’hab !'); assert.equal(a.geste, null); assert.ok(!promet(a.texte) && /téléphone/.test(a.texte));
  const b = dire('Ouais, on y va ! Tiens, regarde, la porte de la Tour Rose est juste là, au bout de la rue. Entre et suis-moi !'); assert.deepEqual(b.geste, { a: 'emmene', nom: L[0].nom }); assert.match(b.texte, /je t’y emmène \?$/);
});
test('à pied tout près, sur le téléphone au loin ou s’il ne marche pas, rien d’un lieu inventé', () => {
  assert.equal(dire('Je t’y emmène ? {{emmene:Longue traboule & Tour Rose}}').geste.a, 'emmene'); assert.equal(dire('Je t’y emmène ? {{emmene:Longue traboule & Tour Rose}}', false).geste.a, 'gps'); assert.equal(dire('Je t’y emmène ? {{emmene:Basilique de Fourvière}}').geste.a, 'gps');
  const c = dire('Je connais un endroit. {{gps:Atlantide}}'); assert.equal(c.geste, null); assert.equal(c.texte, 'Je connais un endroit.'); assert.ok(!/[{}]/.test(dire('Bah {{emmene:Longue trab').texte));
});
test('les conversations ordinaires passent sans une retouche', () => {
  for (const t of ['Il fait beau, hein. Moi, je vais au marché.', 'On va souvent manger chez Dédé, c’est bon.', 'Ma fille vient ce soir, je lui fais des bugnes.', 'Tu viens d’où, toi ?', 'Je te conseille la quenelle.', 'Allez, bonne journée, mon petit !', 'Entre nous, la vue est plus belle le soir.']) { assert.ok(!promet(t), t); assert.equal(dire(t).texte, t); }
  for (const t of ['Follow me!', 'Come with me, it’s close.', 'I’ll take you there.']) assert.ok(promet(t), t);
});
test('la consigne dit les vrais lieux, et « à pied » seulement à portée de jambes', () => {
  const t = consigneVrai(L, true); assert.match(t, /Tour Rose \(180 m, à pied\)/); assert.match(t, /Fourvière \(900 m\)/); assert.ok(A_PIED < 900); assert.ok(!/emmene/.test(consigneVrai(L, false)));
});
